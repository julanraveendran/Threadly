import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
  try {
    const { description } = await request.json()

    if (!description || typeof description !== 'string') {
      return NextResponse.json(
        { error: 'Description is required' },
        { status: 400 }
      )
    }

    // Use OpenAI to refine the description
    const OpenAI = (await import('openai')).default
    const openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY || '',
    })

    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: 'You are a marketing expert. Refine product descriptions to be clear, compelling, and optimized for Reddit marketing. Keep the core value proposition but make it more engaging. Return only the refined description, no additional text.'
        },
        {
          role: 'user',
          content: `Refine this product description: ${description}`
        }
      ],
      temperature: 0.7,
      max_tokens: 300,
    })

    const refinedDescription = response.choices[0]?.message?.content?.trim() || description

    return NextResponse.json({
      refinedDescription,
      success: true
    })
  } catch (error: any) {
    console.error('Error refining description:', error)
    return NextResponse.json(
      { 
        error: error.message || 'Failed to refine description',
        refinedDescription: ''
      },
      { status: 500 }
    )
  }
}



