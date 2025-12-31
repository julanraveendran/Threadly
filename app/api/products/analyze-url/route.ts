import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
  try {
    const { url } = await request.json()

    if (!url || typeof url !== 'string') {
      return NextResponse.json(
        { error: 'URL is required' },
        { status: 400 }
      )
    }

    // Validate URL format
    try {
      new URL(url)
    } catch {
      return NextResponse.json(
        { error: 'Invalid URL format' },
        { status: 400 }
      )
    }

    // Fetch the page content
    let pageContent = ''
    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      })
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }
      
      const html = await response.text()
      
      // Extract text content from HTML (simple approach)
      // Remove script and style tags
      let text = html
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
        .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
      
      // Take first 3000 characters (OpenAI context limit considerations)
      pageContent = text.substring(0, 3000)
    } catch (error) {
      console.error('Error fetching URL:', error)
      // Continue with empty content - user can still input description manually
    }

    // Use OpenAI to analyze and generate product description
    const OpenAI = (await import('openai')).default
    const openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY || '',
    })

    const prompt = pageContent
      ? `Based on the following website content, generate a concise product description (2-3 sentences) that explains what the product does, its key features, and who it's for. Focus on the value proposition.

Website content:
${pageContent}

Product description:`
      : `Based on this URL, generate a concise product description (2-3 sentences) that explains what the product does, its key features, and who it's for. Make reasonable assumptions based on the URL.

URL: ${url}

Product description:`

    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: 'You are a product marketing expert. Generate clear, concise product descriptions based on website content or URLs. Focus on value proposition, key features, and target audience.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      temperature: 0.7,
      max_tokens: 200,
    })

    const description = response.choices[0]?.message?.content?.trim() || ''

    return NextResponse.json({
      description,
      success: true
    })
  } catch (error: any) {
    console.error('Error analyzing URL:', error)
    return NextResponse.json(
      { 
        error: error.message || 'Failed to analyze URL',
        description: '' // Return empty so user can input manually
      },
      { status: 500 }
    )
  }
}

