import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
  try {
    const { productName, description } = await request.json()

    if (!productName || !description) {
      return NextResponse.json(
        { error: 'Product name and description are required' },
        { status: 400 }
      )
    }

    // Use OpenAI to suggest subreddits
    const OpenAI = (await import('openai')).default
    const openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY || '',
    })

    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: 'You are a Reddit expert. Based on a product name and description, suggest exactly 10 relevant subreddits where this product would be well-received. Return ONLY the subreddit names, one per line, without r/ prefix or any other text. Each subreddit should be on its own line.'
        },
        {
          role: 'user',
          content: `Product Name: ${productName}\n\nProduct Description: ${description}\n\nSuggest 10 relevant subreddits:`
        }
      ],
      temperature: 0.7,
      max_tokens: 200,
    })

    const content = response.choices[0]?.message?.content || ''
    
    // Parse subreddit names from response
    const subreddits = content
      .split('\n')
      .map(line => line.trim().replace(/^r\//, '').replace(/^[-*•]\s*/, ''))
      .filter(line => {
        // Filter out empty lines, lines with "subreddit" in them, or lines longer than 21 chars (Reddit limit)
        return line.length > 0 && 
               line.length <= 21 && 
               /^[a-zA-Z0-9_]+$/.test(line) &&
               !line.toLowerCase().includes('subreddit') &&
               !line.toLowerCase().includes('here are') &&
               !line.toLowerCase().includes('suggestions')
      })
      .slice(0, 10) // Ensure max 10

    return NextResponse.json({
      subreddits,
      success: true
    })
  } catch (error: any) {
    console.error('Error suggesting subreddits:', error)
    return NextResponse.json(
      { 
        error: error.message || 'Failed to suggest subreddits',
        subreddits: []
      },
      { status: 500 }
    )
  }
}



