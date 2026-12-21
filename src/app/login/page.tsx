"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ErrorState, LoadingSpinner, SuccessState } from "@/components/Feedback";

export default function LoginPage() {
  return (
    <Suspense fallback={<LoadingSpinner label="Loading…" />}>
      <LoginPageInner />
    </Suspense>
  );
}

function LoginPageInner() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = createClient();

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (loading) return;

    setError(null);
    setLoading(true);

    try {
      const loginValue = email.trim();
      let loginEmail = loginValue;

      // Username login
      if (!loginValue.includes("@")) {
        const { data, error: usernameError } = await supabase.rpc(
          "get_login_email",
          {
            login_username: loginValue,
          }
        );

        if (usernameError || !data) {
          setError("Invalid username/email or password. Please try again.");
          setLoading(false);
          return;
        }

        loginEmail = data;
      }

      // Authenticate
      const { data: authData, error: signInError } =
        await supabase.auth.signInWithPassword({
          email: loginEmail,
          password,
        });

      if (signInError || !authData.user) {
        if (signInError?.code === "email_not_confirmed") {
          setError("Your email is not verified yet — check your inbox");
        } else {
          setError("Invalid username/email or password. Please try again.");
        }
        setLoading(false);
        return;
      }

      // One database call to determine account type
      const { data: role, error: roleError } = await supabase.rpc(
        "get_login_role",
        {
          p_user_id: authData.user.id,
        }
      );

      if (roleError) {
        setError("Could not verify your account. Please try again.");
        setLoading(false);
        return;
      }

      // Keep "Logging in…" visible while navigating.
      // Do NOT reset loading before redirect.
      if (role === "admin") {
        router.replace("/admin");
        return;
      }

      if (role === "sub-agent") {
        router.replace("/sub-agent/dashboard");
        return;
      }

      // Customer
      const redirectTo = searchParams.get("redirectTo") || "/";

      router.replace(redirectTo);
    } catch {
      setError("Something went wrong. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md py-10">
      <div className="card p-6 sm:p-8">
        <h1 className="mb-6 text-xl font-semibold text-gray-100">
          Log in
        </h1>

        {searchParams.get("verified") === "1" && !error && (
          <div className="mb-4">
            <SuccessState message="Your email is verified. Welcome to Blue Whale Casino — log in below." />
          </div>
        )}

        {searchParams.get("error") === "verification_failed" && !error && (
          <div className="mb-4">
            <ErrorState message="That verification link is invalid or has expired. Please log in, or sign up again to get a new link." />
          </div>
        )}

        {error && (
          <div className="mb-4">
            <ErrorState message={error} />
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label-text" htmlFor="email">
              Username/Email
            </label>

            <input
              id="email"
              type="text"
              required
              autoComplete="username"
              className="input-field"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="label-text" htmlFor="password">
                Password
              </label>

              <Link
                href="/forgot-password"
                className="mb-1.5 text-xs text-accent-400 hover:underline"
              >
                Forgot password?
              </Link>
            </div>

            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                className="input-field pr-12"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
              />

              <button
                type="button"
                onClick={() =>
                  setShowPassword((current) => !current)
                }
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                aria-label={
                  showPassword
                    ? "Hide password"
                    : "Show password"
                }
              >
                {showPassword ? "🙈" : "👁️"}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full"
          >
            {loading ? "Logging in…" : "Log in"}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-gray-400">
          Don&apos;t have an account?{" "}
          <Link
            href="/signup"
            className="text-accent-400 hover:underline"
          >
            Sign up
          </Link>
        </p>
      </div>
    </div>
  );
}