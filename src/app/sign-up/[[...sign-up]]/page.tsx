import { SignUp } from "@clerk/nextjs";
import { Suspense } from "react";
import { AuthFrame } from "@/components/auth/AuthFrame";

export const metadata = { title: "Create an account — PolicyPulse" };

export default function SignUpPage() {
  return (
    <AuthFrame
      eyebrow="Create an account"
      title={
        <>
          Follow the laws that move <em className="font-normal text-clay">your</em> market
        </>
      }
    >
      <Suspense fallback={<div className="h-[480px] w-full max-w-[400px] animate-pulse bg-sand/50" />}>
        <SignUp />
      </Suspense>
    </AuthFrame>
  );
}
