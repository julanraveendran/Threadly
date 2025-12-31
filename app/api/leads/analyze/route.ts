import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Use server-side Supabase client
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

const supabase = createClient(supabaseUrl, supabaseServiceKey)

export async function POST(request: NextRequest) {
  try {
    const { leadId } = await request.json()

    if (!leadId) {
      return NextResponse.json(
        { error: 'Lead ID is required' },
        { status: 400 }
      )
    }

    // Get lead details with product information
    const { data: lead, error: leadError } = await supabase
      .from('leads')
      .select(`
        *,
        product:products(*)
      `)
      .eq('id', leadId)
      .single()

    if (leadError || !lead) {
      return NextResponse.json(
        { error: 'Lead not found' },
        { status: 404 }
      )
    }

    if (!lead.product) {
      return NextResponse.json(
        { error: 'Product not found for this lead' },
        { status: 404 }
      )
    }

    const product = lead.product as any
    const productDescription = product.refined_description || product.description

    // Generate AI insights using OpenAI
    const { generateLeadReasoning, generateStrategicAngle } = await import('@/lib/openai')
    const OpenAI = (await import('openai')).default
    const openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY || '',
    })

    // Generate lead reasoning and strategic angle
    const [leadReasoning, strategicAngle] = await Promise.all([
      generateLeadReasoning(lead.post_title, lead.post_content || '', productDescription),
      generateStrategicAngle(lead.post_title, lead.post_content || '', productDescription),
    ])

    // Generate 3-part comment (Hook, Value, Transition) - Anti-ban structure
    const commentResponse = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: 'You are a Reddit marketing expert. Generate a 3-part comment that sounds natural and helpful. Format: 1) HOOK: Validate the OP\'s point (1-2 sentences), 2) VALUE: Provide an actual tip or solution (2-3 sentences), 3) TRANSITION: "I dealt with this too and ended up building [Product] to fix it" (1-2 sentences). NO bullet points, NO marketing speak, NO emojis. Write in natural, conversational paragraphs.'
        },
        {
          role: 'user',
          content: `Post Title: ${lead.post_title}\n\nPost Content: ${lead.post_content || ''}\n\nProduct: ${product.name}\nProduct Description: ${productDescription}\n\nGenerate a 3-part comment following the Hook/Value/Transition framework:`
        }
      ],
      temperature: 0.8,
      max_tokens: 400,
    })

    const conversationOpener = commentResponse.choices[0]?.message?.content?.trim() || ''

    // Update the lead with the AI-generated insights
    const { error: updateError } = await supabase
      .from('leads')
      .update({
        lead_reasoning: leadReasoning,
        conversation_opener: conversationOpener,
        strategic_angle: strategicAngle,
        updated_at: new Date().toISOString(),
      })
      .eq('id', leadId)

    if (updateError) {
      console.error('Error updating lead:', updateError)
      return NextResponse.json(
        { error: 'Failed to update lead with AI insights' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      leadReasoning,
      conversationOpener,
      strategicAngle,
    })
  } catch (error: any) {
    console.error('Error analyzing lead:', error)
    return NextResponse.json(
      { 
        error: error.message || 'Failed to analyze lead',
      },
      { status: 500 }
    )
  }
}

