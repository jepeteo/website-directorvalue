import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { getStripe } from '@/lib/stripe'
import { prisma } from '@/lib/prisma'
import { z } from 'zod'

const customerPortalSchema = z.object({
  customerId: z.string(),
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
    const { customerId } = customerPortalSchema.parse(body)

    // Verify the customer belongs to the authenticated user
    const business = await prisma.business.findFirst({
      where: {
        stripeCustomerId: customerId,
        ownerId: session.user.id,
      },
    })

    if (!business) {
      return NextResponse.json({ error: 'Customer not found' }, { status: 404 })
    }

    // Create customer portal session
    const portalSession = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: `${req.nextUrl.origin}/dashboard/billing`,
    })

    return NextResponse.json({
      url: portalSession.url,
    })
  } catch (error) {
    console.error('Customer portal session creation error:', error)
    return NextResponse.json(
      { error: 'Failed to create customer portal session' },
      { status: 500 }
    )
  }
}
