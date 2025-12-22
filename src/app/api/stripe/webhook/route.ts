import { headers } from 'next/headers'
import { NextRequest, NextResponse } from 'next/server'
import { getStripe } from '@/lib/stripe'
import { prisma } from '@/lib/prisma'
import { env } from '@/lib/validations'
import Stripe from 'stripe'

export async function POST(req: NextRequest) {
  // Get Stripe instance (throws if not configured)
  const stripe = getStripe()
  
  if (!env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json(
      { error: 'Stripe webhook secret not configured' },
      { status: 500 }
    )
  }
  
  const body = await req.text()
  const headersList = await headers()
  const signature = headersList.get('stripe-signature')

  if (!signature) {
    return NextResponse.json(
      { error: 'Missing stripe-signature header' },
      { status: 400 }
    )
  }

  let event: Stripe.Event

  try {
    event = stripe.webhooks.constructEvent(
      body,
      signature,
      env.STRIPE_WEBHOOK_SECRET
    )
  } catch (err) {
    console.error('Webhook signature verification failed:', err)
    return NextResponse.json(
      { error: 'Invalid signature' },
      { status: 400 }
    )
  }

  try {
    switch (event.type) {
      case 'customer.subscription.created':
        await handleSubscriptionCreated(event.data.object as Stripe.Subscription)
        break
      
      case 'customer.subscription.updated':
        await handleSubscriptionUpdated(event.data.object as Stripe.Subscription)
        break
      
      case 'customer.subscription.deleted':
        await handleSubscriptionDeleted(event.data.object as Stripe.Subscription)
        break
      
      case 'invoice.payment_succeeded':
        await handlePaymentSucceeded(event.data.object as Stripe.Invoice)
        break
      
      case 'invoice.payment_failed':
        await handlePaymentFailed(event.data.object as Stripe.Invoice)
        break
      
      case 'customer.subscription.trial_will_end':
        await handleTrialWillEnd(event.data.object as Stripe.Subscription)
        break

      default:
        console.log(`Unhandled event type: ${event.type}`)
    }

    return NextResponse.json({ received: true })
  } catch (error) {
    console.error('Webhook handler error:', error)
    return NextResponse.json(
      { error: 'Webhook handler failed' },
      { status: 500 }
    )
  }
}

async function handleSubscriptionCreated(subscription: Stripe.Subscription) {
  const customerId = subscription.customer as string
  const subscriptionId = subscription.id
  
  // Find business by Stripe customer ID
  const business = await prisma.business.findFirst({
    where: { stripeCustomerId: customerId }
  })

  if (!business) {
    console.error('Business not found for customer:', customerId)
    return
  }

  // Determine plan type from subscription
  const priceId = subscription.items.data[0]?.price.id
  const planType = getPlanTypeFromPriceId(priceId)

  // Update business with subscription details
  await prisma.business.update({
    where: { id: business.id },
    data: {
      stripeSubscriptionId: subscriptionId,
      planType: planType,
      status: 'ACTIVE',
      trialEndsAt: subscription.trial_end 
        ? new Date(subscription.trial_end * 1000) 
        : null,
    }
  })

  console.log(`Subscription created for business ${business.id}: ${planType}`)
}

async function handleSubscriptionUpdated(subscription: Stripe.Subscription) {
  const subscriptionId = subscription.id
  
  // Find business by subscription ID
  const business = await prisma.business.findFirst({
    where: { stripeSubscriptionId: subscriptionId }
  })

  if (!business) {
    console.error('Business not found for subscription:', subscriptionId)
    return
  }

  // Determine plan type from subscription
  const priceId = subscription.items.data[0]?.price.id
  const planType = getPlanTypeFromPriceId(priceId)

  // Update business with new subscription details
  await prisma.business.update({
    where: { id: business.id },
    data: {
      planType: planType,
      status: subscription.status === 'active' ? 'ACTIVE' : 'SUSPENDED',
      trialEndsAt: subscription.trial_end 
        ? new Date(subscription.trial_end * 1000) 
        : null,
    }
  })

  console.log(`Subscription updated for business ${business.id}: ${planType}`)
}

async function handleSubscriptionDeleted(subscription: Stripe.Subscription) {
  const subscriptionId = subscription.id
  
  // Find business by subscription ID
  const business = await prisma.business.findFirst({
    where: { stripeSubscriptionId: subscriptionId }
  })

  if (!business) {
    console.error('Business not found for subscription:', subscriptionId)
    return
  }

  // Downgrade to free trial or inactive status
  await prisma.business.update({
    where: { id: business.id },
    data: {
      planType: 'FREE_TRIAL',
      status: 'SUSPENDED',
      stripeSubscriptionId: null,
      trialEndsAt: null,
    }
  })

  console.log(`Subscription deleted for business ${business.id}`)
}

async function handlePaymentSucceeded(invoice: Stripe.Invoice) {
  const customerId = invoice.customer as string
  
  // Find business by customer ID
  const business = await prisma.business.findFirst({
    where: { stripeCustomerId: customerId }
  })

  if (!business) {
    console.error('Business not found for customer:', customerId)
    return
  }

  // Update business status to active on successful payment
  await prisma.business.update({
    where: { id: business.id },
    data: {
      status: 'ACTIVE',
    }
  })

  console.log(`Payment succeeded for business ${business.id}`)
}

async function handlePaymentFailed(invoice: Stripe.Invoice) {
  const customerId = invoice.customer as string
  
  // Find business by customer ID
  const business = await prisma.business.findFirst({
    where: { stripeCustomerId: customerId }
  })

  if (!business) {
    console.error('Business not found for customer:', customerId)
    return
  }

  // Handle payment failure - could send notification email here
  console.log(`Payment failed for business ${business.id}`)
  
  // Note: Don't immediately deactivate - Stripe handles dunning management
  // You might want to send notification emails or flag for admin attention
}

async function handleTrialWillEnd(subscription: Stripe.Subscription) {
  const customerId = subscription.customer as string
  
  // Find business by customer ID
  const business = await prisma.business.findFirst({
    where: { stripeCustomerId: customerId }
  })

  if (!business) {
    console.error('Business not found for customer:', customerId)
    return
  }

  // Send trial ending notification
  console.log(`Trial will end for business ${business.id}`)
  
  // Here you could send an email notification about trial ending
  // await sendTrialEndingEmail(business)
}

function getPlanTypeFromPriceId(priceId: string | undefined): 'BASIC' | 'PRO' | 'VIP' | 'FREE_TRIAL' {
  if (!priceId) return 'FREE_TRIAL'
  
  // Map Stripe price IDs to plan types
  // These would be the actual price IDs from your Stripe dashboard
  const priceMap: Record<string, 'BASIC' | 'PRO' | 'VIP'> = {
    'price_basic_monthly': 'BASIC',
    'price_pro_monthly': 'PRO', 
    'price_vip_monthly': 'VIP',
  }
  
  return priceMap[priceId] || 'FREE_TRIAL'
}
