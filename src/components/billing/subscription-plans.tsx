"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Check, Crown, Zap, Star } from "lucide-react";
import { createCheckoutSession } from "@/lib/stripe-client";
import { useToast } from "@/hooks/use-toast";

interface SubscriptionPlansProps {
  businessId: string;
  currentPlan?: "FREE_TRIAL" | "BASIC" | "PRO" | "VIP";
  customerId?: string | undefined;
}

const plans = [
  {
    id: "BASIC" as const,
    name: "Basic",
    price: 5.99,
    description: "Perfect for small businesses starting out",
    icon: Crown,
    features: [
      "Single business listing",
      "Basic business information",
      "Search listing inclusion",
      "Customer support",
    ],
    popular: false,
  },
  {
    id: "PRO" as const,
    name: "Pro",
    price: 12.99,
    description: "Advanced features for growing businesses",
    icon: Zap,
    features: [
      "Everything in Basic",
      "Business logo and images",
      "Service listings",
      "Business hours display",
      "Google Maps integration",
      "Enhanced business profile",
    ],
    popular: true,
  },
  {
    id: "VIP" as const,
    name: "VIP",
    price: 19.99,
    description: "Premium features for established businesses",
    icon: Star,
    features: [
      "Everything in Pro",
      "Top placement in category",
      "Hide email address",
      "Contact form relay",
      "Priority customer support",
      "Advanced analytics",
      "Featured listing badge",
      "Self-service management",
    ],
    popular: false,
  },
];

export default function SubscriptionPlans({
  businessId,
  currentPlan = "FREE_TRIAL",
  customerId,
}: SubscriptionPlansProps) {
  const [loading, setLoading] = useState<string | null>(null);
  const { toast } = useToast();

  const handleUpgrade = async (planType: "BASIC" | "PRO" | "VIP") => {
    if (currentPlan === planType) {
      toast({
        description: `You're already on the ${planType} plan`,
        variant: "default",
      });
      return;
    }

    setLoading(planType);

    try {
      const { url } = await createCheckoutSession(planType, businessId);

      // Redirect to Stripe Checkout
      window.location.href = url;
    } catch (error) {
      console.error("Checkout error:", error);
      toast({
        title: "Error",
        description: "Failed to start checkout process. Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(null);
    }
  };

  const handleManageBilling = async () => {
    if (!customerId) {
      toast({
        title: "Error",
        description: "No billing information found",
        variant: "destructive",
      });
      return;
    }

    setLoading("manage");

    try {
      const response = await fetch("/api/stripe/customer-portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerId }),
      });

      if (!response.ok) throw new Error("Failed to create portal session");

      const { url } = await response.json();
      window.location.href = url;
    } catch (error) {
      console.error("Portal error:", error);
      toast({
        title: "Error",
        description: "Failed to open billing portal. Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h2 className="text-3xl font-bold mb-2">Choose Your Plan</h2>
        <p className="text-muted-foreground mb-6">
          All plans include a 30-day free trial. Cancel anytime.
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        {plans.map((plan) => {
          const Icon = plan.icon;
          const isCurrentPlan = currentPlan === plan.id;
          const isLoading = loading === plan.id;

          return (
            <Card
              key={plan.id}
              className={`relative ${
                plan.popular ? "border-primary shadow-lg" : ""
              }`}
            >
              {plan.popular && (
                <Badge className="absolute -top-2 left-1/2 transform -translate-x-1/2">
                  Most Popular
                </Badge>
              )}

              <CardHeader className="text-center">
                <div className="mx-auto w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mb-4">
                  <Icon className="w-6 h-6 text-primary" />
                </div>
                <CardTitle className="text-xl">{plan.name}</CardTitle>
                <CardDescription>{plan.description}</CardDescription>
                <div className="text-3xl font-bold mt-4">
                  €{plan.price}
                  <span className="text-sm font-normal text-muted-foreground">
                    /month
                  </span>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <ul className="space-y-2">
                  {plan.features.map((feature, index) => (
                    <li key={index} className="flex items-center gap-2 text-sm">
                      <Check className="w-4 h-4 text-green-600 flex-shrink-0" />
                      {feature}
                    </li>
                  ))}
                </ul>

                {isCurrentPlan ? (
                  <Button variant="outline" className="w-full" disabled>
                    Current Plan
                  </Button>
                ) : (
                  <Button
                    className="w-full"
                    variant={plan.popular ? "default" : "outline"}
                    onClick={() => handleUpgrade(plan.id)}
                    disabled={isLoading}
                  >
                    {isLoading ? "Processing..." : "Start Free Trial"}
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {customerId && currentPlan !== "FREE_TRIAL" && (
        <div className="text-center">
          <Button
            variant="ghost"
            onClick={handleManageBilling}
            disabled={loading === "manage"}
          >
            {loading === "manage"
              ? "Loading..."
              : "Manage Billing & Subscription"}
          </Button>
        </div>
      )}
    </div>
  );
}
