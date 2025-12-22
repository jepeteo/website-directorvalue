import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { getStripe, PLAN_CONFIG } from '@/lib/stripe'
import { prisma } from '@/lib/prisma'
import { z } from 'zod'

const createCheckoutSchema = z.object({
  planType: z.enum(['BASIC', 'PRO', 'VIP']),
  businessId: z.string(),
})

export async function POST(req: NextRequest) {
  try {
    // Get Stripe instance (throws if not configured)
    const stripe = getStripe()
    
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    const { planType, businessId } = createCheckoutSchema.parse(body)

    // Verify business ownership
    const business = await prisma.business.findFirst({
      where: {
        id: businessId,
        ownerId: session.user.id,
      },
    })

    if (!business) {
      return NextResponse.json({ error: 'Business not found' }, { status: 404 })
    }

    // Get or create Stripe customer
    let customerId = business.stripeCustomerId

    if (!customerId) {
      const customer = await stripe.customers.create({
        email: session.user.email!,
        ...(session.user.name && { name: session.user.name }),
        metadata: {
          userId: session.user.id,
          businessId: business.id,
        },
      })
      
      customerId = customer.id
      
      // Update business with customer ID
      await prisma.business.update({
        where: { id: business.id },
        data: { stripeCustomerId: customerId },
      })
    }

    const planConfig = PLAN_CONFIG[planType]
    
    // Create checkout session
    const checkoutSession = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [
        {
          price_data: {
            currency: planConfig.currency,
            product_data: {
              name: `${planConfig.name} Plan`,
              description: `Director Value ${planConfig.name} subscription`,
            },
            unit_amount: Math.round(planConfig.price * 100), // Convert to cents
            recurring: {
              interval: planConfig.interval,
            },
          },
          quantity: 1,
        },
      ],
      subscription_data: {
        trial_period_days: 30, // 30-day trial for all plans
        metadata: {
          businessId: business.id,
          planType: planType,
        },
      },
      success_url: `${req.nextUrl.origin}/dashboard/billing?success=true&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${req.nextUrl.origin}/dashboard/billing?canceled=true`,
      metadata: {
        businessId: business.id,
        planType: planType,
        userId: session.user.id,
      },
    })

    return NextResponse.json({
      url: checkoutSession.url,
      sessionId: checkoutSession.id,
    })
  } catch (error) {
    console.error('Checkout session creation error:', error)
    return NextResponse.json(
      { error: 'Failed to create checkout session' },
      { status: 500 }
    )
  }
}
