import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

const supabase = createClient(supabaseUrl, supabaseServiceKey)

export async function POST(request: NextRequest) {
  try {
    const { productId, subreddit } = await request.json()

    if (!productId) {
      return NextResponse.json(
        { error: 'Product ID is required' },
        { status: 400 }
      )
    }

    // Get product details including wins
    const { data: product, error: productError } = await supabase
      .from('products')
      .select('*')
      .eq('id', productId)
      .single()

    if (productError || !product) {
      return NextResponse.json(
        { error: 'Product not found' },
        { status: 404 }
      )
    }

    const productDescription = product.refined_description || product.description
    const wins = product.wins || []

    // Use OpenAI to generate Success Story post
    const OpenAI = (await import('openai')).default
    const openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY || '',
    })

    const winsText = wins.length > 0 
      ? `Recent wins: ${wins.join(', ')}`
      : 'No specific wins provided - use reasonable examples like "$100 MRR" or "First 10 users"'

    const prompt = `Generate a Reddit "Success Story" post following this framework:

1. HOOK: Start with a personal win from these wins: ${winsText}
2. BODY: Be vulnerable - share the failure or struggle before the win. Make it relatable and authentic.
3. CTA: End with a "Soft Drop" - something like "I built a small tool to help with this, let me know if you want the link" - never directly pitch or use marketing language.

Product: ${product.name}
Product Description: ${productDescription}
Target Subreddit: ${subreddit || 'general'}

Guidelines:
- Write in first person, conversational tone
- NO bullet points
- NO marketing speak or sales language
- NO excessive emojis (max 1-2 if needed)
- Be authentic, vulnerable, and helpful
- Keep it between 300-500 words
- Make it sound like a real Reddit post, not an ad

Generate the post:`

    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: 'You are a Reddit marketing expert who creates authentic, viral-worthy posts. Write in a natural, conversational style that Redditors trust. Avoid all marketing language, bullet points, and emoji spam.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      temperature: 0.8,
      max_tokens: 800,
    })

    const postContent = response.choices[0]?.message?.content?.trim() || ''

    return NextResponse.json({
      success: true,
      postContent,
      title: `${product.name} Success Story`,
    })
  } catch (error: any) {
    console.error('Error generating success story post:', error)
    return NextResponse.json(
      { 
        error: error.message || 'Failed to generate success story post',
        postContent: ''
      },
      { status: 500 }
    )
  }
}


