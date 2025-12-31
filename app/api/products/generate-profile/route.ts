import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
  try {
    const { url, pageContent } = await request.json()

    if (!url || typeof url !== 'string') {
      return NextResponse.json(
        { error: 'URL is required' },
        { status: 400 }
      )
    }

    // Use OpenAI to generate Product Profile (Name, USP, Pain Points)
    const OpenAI = (await import('openai')).default
    const openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY || '',
    })

    const prompt = pageContent
      ? `Based on the following website content, extract:
1. Product Name
2. Unique Selling Proposition (USP) - What makes it unique?
3. Pain Points Solved - What problems does it solve for users?

Format your response as JSON with keys: name, usp, painPoints (array of strings).

Website content:
${pageContent.substring(0, 4000)}

JSON response:`
      : `Based on this URL, generate a product profile. Format as JSON with keys: name, usp, painPoints (array of strings).

URL: ${url}

JSON response:`

    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: 'You are a product analyst. Extract product information and format as JSON. Return only valid JSON.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      temperature: 0.7,
      response_format: { type: 'json_object' },
    })

    const content = response.choices[0]?.message?.content || '{}'
    let productProfile
    try {
      productProfile = JSON.parse(content)
    } catch (e) {
      // Fallback parsing if JSON is wrapped
      productProfile = {
        name: productProfile?.name || '',
        usp: productProfile?.usp || '',
        painPoints: Array.isArray(productProfile?.painPoints) ? productProfile.painPoints : []
      }
    }

    return NextResponse.json({
      name: productProfile.name || '',
      usp: productProfile.usp || '',
      painPoints: Array.isArray(productProfile.painPoints) ? productProfile.painPoints : [],
      success: true
    })
  } catch (error: any) {
    console.error('Error generating product profile:', error)
    return NextResponse.json(
      { 
        error: error.message || 'Failed to generate product profile',
        name: '',
        usp: '',
        painPoints: []
      },
      { status: 500 }
    )
  }
}


