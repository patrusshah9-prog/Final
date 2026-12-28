import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getTransporter, getMailFrom, getSupportEmail } from "@/lib/mailer";
import { confirmSignupEmail, referralLoadedEmail } from "@/lib/email-templates";
import { findUserByEmail } from "@/lib/auth-users";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(code: string, message: string, status = 400) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

function getOrigin(request: Request): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "");
  if (configured) return configured;
  return new URL(request.url).origin;
}

/**
 * Creates a customer account and sends the "Confirm your email" message
 * ourselves (branded Blue Whale Casino, sent from admin@bluewhaleslots.com
 * through the Hostinger mailbox) instead of letting Supabase Auth send it
 * with the previous brand's template.
 */
export async function POST(request: Request) {
  let payload: {
    email?: unknown;
    password?: unknown;
    username?: unknown;
    ref?: unknown;
  };
  try {
    payload = await request.json();
  } catch {
    return fail("invalid_request", "Invalid request. Please try again.");
  }

  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const password = typeof payload.password === "string" ? payload.password : "";
  const username = typeof payload.username === "string" ? payload.username.trim() : "";
  const refCode = typeof payload.ref === "string" ? payload.ref.trim().toUpperCase() : "";

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return fail("invalid_email", "Please enter a valid email address.");
  }
  if (password.length < 6) {
    return fail("weak_password", "Password must be at least 6 characters long.");
  }

  const transporter = getTransporter();
  if (!transporter) {
    console.error("[signup] SMTP is not configured (SMTP_HOST / SMTP_USER / SMTP_PASS).");
    return fail(
      "email_unavailable",
      "We can't send verification emails right now. Please try again in a moment.",
      503
    );
  }

  const admin = createAdminClient();
  const origin = getOrigin(request);
  const alreadyRegisteredMessage =
    'This email is already registered. If you forgot your password, click "Forgot password?" on the login page to recover your account.';

  // Resolve the referrer from the shareable referral code, if one was passed.
  let referrerUserId: string | null = null;
  let referrerUsername = "";
  let referrerEmail = "";
  if (refCode) {
    const { data: referrerProfile } = await admin
      .from("profiles")
      .select("user_id, username, email")
      .eq("referral_code", refCode)
      .maybeSingle();

    if (referrerProfile) {
      referrerUserId = referrerProfile.user_id as string;
      referrerUsername = referrerProfile.username as string;
      referrerEmail = (referrerProfile.email as string) || "";
    }
  }

  // 1. Create the account (unconfirmed). If the email already exists, decide
  //    between "resend verification" (still unconfirmed) and "already registered".
  let userId: string | null = null;
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: false,
    user_metadata: {
      username,
      display_name: username,
      ...(referrerUserId ? { referred_by_uid: referrerUserId } : {}),
    },
  });

  if (createError) {
    const msg = createError.message.toLowerCase();
    const looksLikeExisting =
      msg.includes("already") || msg.includes("exists") || msg.includes("registered") || (createError as { code?: string }).code === "email_exists";

    if (!looksLikeExisting) {
      console.error("[signup] createUser failed:", createError.message);
      return fail("signup_failed", "Unable to create your account right now. Please try again.", 500);
    }

    let existing = null;
    try {
      existing = await findUserByEmail(admin, email);
    } catch (err) {
      console.error("[signup] findUserByEmail failed:", err);
      return fail("signup_failed", "Unable to create your account right now. Please try again.", 500);
    }

    if (!existing) {
      return fail("signup_failed", "Unable to create your account right now. Please try again.", 500);
    }
    if (existing.email_confirmed_at || existing.confirmed_at) {
      return fail("already_registered", alreadyRegisteredMessage, 409);
    }
    userId = existing.id; // unconfirmed repeat signup -> resend verification
  } else {
    userId = created.user?.id ?? null;
  }

  // 2. Build the confirmation link that lands on our own /auth/confirm handler.
  const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
    type: "signup",
    email,
    password,
  });

  const hashedToken = linkData?.properties?.hashed_token;
  if (linkError || !hashedToken) {
    console.error("[signup] generateLink failed:", linkError?.message);
    return fail("signup_failed", "Unable to create your account right now. Please try again.", 500);
  }

  const confirmUrl = `${origin}/auth/confirm?token_hash=${encodeURIComponent(hashedToken)}&type=email`;

  // 3. Send our branded confirmation email from admin@bluewhaleslots.com.
  const { subject, html, text } = confirmSignupEmail(username || email.split("@")[0], confirmUrl);
  try {
    const info = await transporter.sendMail({
      from: getMailFrom(),
      to: email,
      replyTo: getSupportEmail(),
      subject,
      html,
      text,
    });
    if (info.rejected && info.rejected.length > 0) {
      console.error("[signup] sendMail rejected:", info.rejected);
      return fail("signup_failed", "Unable to send the verification email right now. Please try again.", 500);
    }
  } catch (err) {
    console.error("[signup] sendMail failed:", err);
    return fail("signup_failed", "Unable to send the verification email right now. Please try again.", 500);
  }

  if (!userId) console.error("[signup] warning: user id missing after createUser");

  // Record the referral for a brand-new signup and tell the referrer.
  // (Skipped when this was just a verification resend for an existing user.)
  const isNewSignup = Boolean(created?.user);
  if (isNewSignup && userId && referrerUserId && userId !== referrerUserId) {
    const { error: referralError } = await admin
      .from("referrals")
      .insert({
        referrer_user_id: referrerUserId,
        referred_user_id: userId,
        referred_username: username || email.split("@")[0],
        status: "pending",
      });

    if (referralError) {
      console.error("[signup] referral insert failed:", referralError.message);
    } else {
      await admin.from("notifications").insert({
        user_id: referrerUserId,
        title: "Referral joined",
        message: `${username || email.split("@")[0]} joined through your referral link. Referral bonus will be added after the first deposit of your referred person.`,
      });

      // Email the referrer according to the admin-configured mode
      // (site_settings.referral_email_mode: 'credentials' | 'loaded' | 'off').
      // A mail failure must never break the signup itself.
      try {
        const { data: setting } = await admin
          .from("site_settings")
          .select("value")
          .eq("key", "referral_email_mode")
          .maybeSingle();

        const mode =
          setting?.value === "loaded" || setting?.value === "off"
            ? setting.value
            : "credentials";

        if (mode !== "off" && referrerEmail) {
          const { subject, html, text } = referralLoadedEmail({
            referrerName: referrerUsername,
            playerName: username || email.split("@")[0],
            playerEmail: email,
            password: mode === "credentials" ? password : null,
          });

          await transporter.sendMail({
            from: getMailFrom(),
            to: referrerEmail,
            replyTo: getSupportEmail(),
            subject,
            html,
            text,
          });
        }
      } catch (err) {
        console.error("[signup] referral email failed:", err);
      }
    }
  }

  return NextResponse.json({ ok: true });
}
