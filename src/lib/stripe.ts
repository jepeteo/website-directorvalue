import Stripe from 'stripe'
import { env } from './validations'

// Stripe client - initialized lazily to allow build without keys
let stripeInstance: Stripe | null = null

export function getStripe(): Stripe {
  if (!env.STRIPE_SECRET_KEY) {
    throw new Error('STRIPE_SECRET_KEY is not configured')
  }
  if (!stripeInstance) {
    stripeInstance = new Stripe(env.STRIPE_SECRET_KEY, {
      apiVersion: '2025-07-30.basil',
      typescript: true,
    })
  }
  return stripeInstance
}

// Legacy export for backwards compatibility - use getStripe() instead
export const stripe = env.STRIPE_SECRET_KEY 
  ? new Stripe(env.STRIPE_SECRET_KEY, {
      apiVersion: '2025-07-30.basil',
      typescript: true,
    })
  : (null as unknown as Stripe)

// Stripe product IDs (these should be created in Stripe Dashboard)
export const STRIPE_PLANS = {
  BASIC: 'plan_basic_monthly',
  PRO: 'plan_pro_monthly', 
  VIP: 'plan_vip_monthly',
} as const

// Plan configuration
export const PLAN_CONFIG = {
  BASIC: {
    name: 'Basic',
    price: 5.99,
    currency: 'eur',
    interval: 'month',
    features: [
      'Single business listing',
      'Basic business information',
      'Search listing inclusion',
      'Customer support',
    ],
  },
  PRO: {
    name: 'Pro',
    price: 12.99,
    currency: 'eur',
    interval: 'month',
    features: [
      'Everything in Basic',
      'Business logo and images',
      'Service listings',
      'Business hours display',
      'Google Maps integration',
      'Enhanced business profile',
    ],
  },
  VIP: {
    name: 'VIP',
    price: 19.99,
    currency: 'eur',
    interval: 'month',
    features: [
      'Everything in Pro',
      'Top placement in category',
      'Hide email address',
      'Contact form relay',
      'Priority customer support',
      'Advanced analytics',
      'Featured listing badge',
      'Self-service management',
    ],
  },
} as const

export type PlanType = keyof typeof PLAN_CONFIG
