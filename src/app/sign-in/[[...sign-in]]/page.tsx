import { SignIn } from "@clerk/nextjs";
import { Suspense } from "react";
import { AuthFrame } from "@/components/auth/AuthFrame";

export const metadata = { title: "Sign in — PolicyPulse" };

export default function SignInPage() {
  return (
    <AuthFrame
      eyebrow="Welcome back"
      title={
        <>
          Pick up where <em className="font-normal text-clay">policy</em> left off
        </>
      }
    >
      <Suspense fallback={<div className="h-[480px] w-full max-w-[400px] animate-pulse bg-sand/50" />}>
        <SignIn />
      </Suspense>
    </AuthFrame>
  );
}
