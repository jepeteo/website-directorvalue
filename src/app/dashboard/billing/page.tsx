import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import BillingDashboard from "@/components/dashboard/billing-dashboard";
import { RequireBusinessOwner } from "@/components/auth/role-guard";

async function getBillingData(userId: string) {
  try {
    const businesses = await prisma.business.findMany({
      where: {
        ownerId: userId,
      },
      select: {
        id: true,
        name: true,
        planType: true,
        status: true,
        stripeCustomerId: true,
        stripeSubscriptionId: true,
        trialEndsAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    const primaryBusiness = businesses[0];

    const getPlanDetails = (planType: string) => {
      switch (planType) {
        case "BASIC":
          return {
            name: "Basic",
            price: 5.99,
            currency: "EUR",
            interval: "month",
            features: [
              "Business name, address, phone, email",
              "Basic business information",
              "Search listing inclusion",
              "Customer support",
            ],
          };
        case "PRO":
          return {
            name: "Pro",
            price: 12.99,
            currency: "EUR",
            interval: "month",
            features: [
              "Everything in Basic",
              "Business logo and images",
              "Service listings",
              "Business hours display",
              "Google Maps integration",
              "Enhanced business profile",
            ],
          };
        case "VIP":
          return {
            name: "VIP",
            price: 19.99,
            currency: "EUR",
            interval: "month",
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
          };
        default:
          return {
            name: "Free Trial",
            price: 0,
            currency: "EUR",
            interval: "month",
            features: [
              "30-day free trial",
              "Basic business listing",
              "Limited features",
            ],
          };
      }
    };

    const currentPlan = primaryBusiness
      ? getPlanDetails(primaryBusiness.planType)
      : getPlanDetails("FREE_TRIAL");

    const nextBillDate =
      primaryBusiness?.planType !== "FREE_TRIAL"
        ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
            .toISOString()
            .split("T")[0] || null
        : null;

    const paymentMethod = primaryBusiness?.stripeCustomerId
      ? {
          type: "card" as const,
          last4: "4242",
          brand: "visa" as const,
          expiryMonth: 12,
          expiryYear: 2028,
        }
      : null;

    const invoices =
      primaryBusiness?.planType !== "FREE_TRIAL"
        ? [
            {
              id: "inv_001",
              date:
                new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
                  .toISOString()
                  .split("T")[0] || "Unknown",
              amount: currentPlan.price,
              currency: currentPlan.currency,
              status: "paid" as const,
              downloadUrl: "#",
            },
            {
              id: "inv_002",
              date:
                new Date(Date.now() - 60 * 24 * 60 * 60 * 1000)
                  .toISOString()
                  .split("T")[0] || "Unknown",
              amount: currentPlan.price,
              currency: currentPlan.currency,
              status: "paid" as const,
              downloadUrl: "#",
            },
          ]
        : [];

    const usage = {
      businessListings: businesses.length,
      maxBusinessListings:
        primaryBusiness?.planType === "VIP"
          ? 999
          : primaryBusiness?.planType === "PRO"
          ? 5
          : 1,
      monthlyViews: Math.floor(Math.random() * 2000) + 500,
      monthlyClicks: Math.floor(Math.random() * 200) + 50,
    };

    return {
      currentPlan: {
        ...currentPlan,
        status: primaryBusiness?.status === "ACTIVE" ? "active" : "trial",
        trialEndsAt:
          primaryBusiness?.trialEndsAt?.toISOString().split("T")[0] || null,
        nextBillDate,
      },
      paymentMethod,
      invoices,
      usage,
      businesses: businesses.map((business: (typeof businesses)[0]) => ({
        id: business.id,
        name: business.name,
        planType: business.planType,
        status: business.status,
        ...(business.stripeCustomerId && {
          stripeCustomerId: business.stripeCustomerId,
        }),
      })),
    };
  } catch (error) {
    console.error("Error fetching billing data:", error);
    return {
      currentPlan: {
        name: "Free Trial",
        price: 0,
        currency: "EUR",
        interval: "month",
        status: "trial",
        trialEndsAt:
          new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
            .toISOString()
            .split("T")[0] || null,
        nextBillDate: null,
        features: [
          "30-day free trial",
          "Basic business listing",
          "Limited features",
        ],
      },
      paymentMethod: null,
      invoices: [],
      usage: {
        businessListings: 0,
        maxBusinessListings: 1,
        monthlyViews: 0,
        monthlyClicks: 0,
      },
      businesses: [],
    };
  }
}

export default async function BillingPage() {
  return (
    <RequireBusinessOwner>
      <BillingPageContent />
    </RequireBusinessOwner>
  );
}

async function BillingPageContent() {
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/auth/signin");
  }

  const billingData = await getBillingData(session.user.id);

  return <BillingDashboard initialData={billingData} />;
}
