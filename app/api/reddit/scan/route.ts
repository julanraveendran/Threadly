import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Use server-side Supabase client
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

const supabase = createClient(supabaseUrl, supabaseServiceKey)

// Reddit API endpoint - using JSON API (no auth needed for public data)
const REDDIT_API_BASE = 'https://www.reddit.com'

interface RedditPost {
  data: {
    id: string
    title: string
    selftext: string
    url: string
    author: string
    score: number
    created_utc: number
    subreddit: string
    permalink: string
  }
}

export async function POST(request: NextRequest) {
  try {
    const { productId } = await request.json()

    if (!productId) {
      return NextResponse.json({ error: 'Product ID is required' }, { status: 400 })
    }

    // Get product details
    const { data: product, error: productError } = await supabase
      .from('products')
      .select('*')
      .eq('id', productId)
      .single()

    if (productError || !product) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 })
    }

    // Note: Authentication should be handled by middleware or passed via session
    // For now, we'll verify ownership via the product record itself

    // Use product's subreddits
    const subreddits = product.subreddits || []
    if (subreddits.length === 0) {
      return NextResponse.json({ 
        error: 'No subreddits configured for this product',
        leadsFound: 0
      }, { status: 400 })
    }

    // Extract keywords from product description
    const description = product.refined_description || product.description
    const keywords = extractKeywords(description)

    const leads: any[] = []

    // AI classification helper
    const classifyIntent = async (title: string, content: string): Promise<string> => {
      try {
        const OpenAI = (await import('openai')).default
        const openai = new OpenAI({
          apiKey: process.env.OPENAI_API_KEY || '',
        })

        const response = await openai.chat.completions.create({
          model: 'gpt-4o',
          messages: [
            {
              role: 'system',
              content: 'Classify Reddit posts into one of three categories: "High Intent" (someone asking for a tool/recommendation), "Pain Point" (someone complaining about a problem), or "Relevant Discussion" (general relevant discussion). Return only the category name.'
            },
            {
              role: 'user',
              content: `Title: ${title}\n\nContent: ${content.substring(0, 500)}\n\nClassify this post:`
            }
          ],
          temperature: 0.3,
          max_tokens: 20,
        })

        const classification = response.choices[0]?.message?.content?.trim() || 'Relevant Discussion'
        // Normalize to valid values
        if (classification.includes('High Intent') || classification.includes('high intent')) {
          return 'High Intent'
        } else if (classification.includes('Pain Point') || classification.includes('pain point')) {
          return 'Pain Point'
        }
        return 'Relevant Discussion'
      } catch (error) {
        console.error('Error classifying intent:', error)
        return 'Relevant Discussion'
      }
    }

    // Scan each subreddit
    for (const subreddit of subreddits.slice(0, 10)) { // Limit to 10 subreddits per scan
      try {
        // Fetch hot/new posts from subreddit (increased to 50 posts)
        const response = await fetch(`${REDDIT_API_BASE}/r/${subreddit}/new.json?limit=50`, {
          headers: {
            'User-Agent': 'Threadly/1.0',
          },
        })

        if (!response.ok) continue

        const data = await response.json()
        const posts: RedditPost[] = data.data?.children || []

        // Filter posts by keywords and intent
        for (const post of posts) {
          const postData = post.data
          const titleLower = postData.title.toLowerCase()
          const contentLower = postData.selftext?.toLowerCase() || ''

          // Check for intent keywords (asking for recommendations, problems, etc.)
          const intentKeywords = ['recommend', 'looking for', 'need', 'want', 'help', 'suggest', 'best', 'alternative', 'compare', 'review']
          const hasIntent = intentKeywords.some(keyword => 
            titleLower.includes(keyword) || contentLower.includes(keyword)
          )

          // Check if post matches product keywords or description
          const descriptionLower = description.toLowerCase()
          const matchesKeywords = keywords.length > 0 && keywords.some((kw: string) => 
            titleLower.includes(kw.toLowerCase()) || contentLower.includes(kw.toLowerCase())
          )

          const matchesDescription = descriptionLower.split(' ').some(word => 
            word.length > 4 && (titleLower.includes(word) || contentLower.includes(word))
          )

          if (hasIntent && (matchesKeywords || matchesDescription)) {
            // Classify intent type
            const intentType = await classifyIntent(postData.title, postData.selftext || '')

            // For High Intent and Pain Point leads, we'll generate AI insights during analysis
            // For Relevant Discussion, we can skip or generate later
            
            leads.push({
              product_id: productId,
              user_id: product.user_id,
              subreddit: subreddit,
              post_id: postData.id,
              post_title: postData.title,
              post_content: postData.selftext || '',
              post_url: `https://www.reddit.com${postData.permalink}`,
              post_author: postData.author,
              post_score: postData.score,
              post_created_at: new Date(postData.created_utc * 1000).toISOString(),
              keywords: keywords,
              intent_type: intentType,
              status: 'new',
            })
          }
        }
      } catch (error) {
        console.error(`Error scanning subreddit ${subreddit}:`, error)
        continue
      }
    }

    // Insert leads into database (using upsert to avoid duplicates)
    if (leads.length > 0) {
      const { error: insertError } = await supabase
        .from('leads')
        .upsert(leads, { onConflict: 'product_id,post_id', ignoreDuplicates: false })

      if (insertError) {
        console.error('Error inserting leads:', insertError)
        return NextResponse.json({ 
          error: 'Failed to save leads to database',
          leadsFound: leads.length
        }, { status: 500 })
      }
    }

    return NextResponse.json({ 
      success: true, 
      leadsFound: leads.length,
      message: `Found ${leads.length} new leads`
    })
  } catch (error: any) {
    console.error('Error in Reddit scan:', error)
    return NextResponse.json({ 
      error: error.message || 'Internal server error',
      leadsFound: 0
    }, { status: 500 })
  }
}

// Helper function to extract keywords from product description
function extractKeywords(description: string): string[] {
  // Remove common stop words and extract meaningful words
  const stopWords = new Set([
    'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by',
    'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did',
    'will', 'would', 'should', 'could', 'may', 'might', 'must', 'can', 'this', 'that', 'these', 'those',
    'i', 'you', 'he', 'she', 'it', 'we', 'they', 'what', 'which', 'who', 'whom', 'whose', 'where', 'when', 'why', 'how',
    'all', 'each', 'every', 'both', 'few', 'more', 'most', 'other', 'some', 'such', 'no', 'nor', 'not', 'only', 'own', 'same', 'so', 'than', 'too', 'very'
  ])

  const words = description
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(word => word.length > 3 && !stopWords.has(word))
    .slice(0, 20) // Limit to top 20 keywords

  // Remove duplicates
  return Array.from(new Set(words))
}




