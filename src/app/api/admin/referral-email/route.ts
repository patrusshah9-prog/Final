import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/supabase/authz";
import { getTransporter, getMailFrom, getSupportEmail } from "@/lib/mailer";
import { referralLoadedEmail } from "@/lib/email-templates";

/**
 * Manual "account loaded" email to the referrer.
 *
 * POST { referral_id, include_password, password? }
 *
 * - include_password = true  → email carries the referred player's account
 *   + the password the admin typed in the form (never stored anywhere).
 * - include_password = false → email only announces that the account was
 *   loaded, with the player's account email.
 */
export async function POST(request: Request) {
  const profile = await getCurrentProfile();

  if (!profile || profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: {
    referral_id?: string;
    include_password?: boolean;
    password?: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const referralId = typeof body.referral_id === "string" ? body.referral_id : "";
  const includePassword = Boolean(body.include_password);
  const password = typeof body.password === "string" ? body.password.trim() : "";

  if (!referralId) {
    return NextResponse.json({ error: "Missing referral id." }, { status: 400 });
  }

  if (includePassword && !password) {
    return NextResponse.json(
      { error: "Enter the player's password to include it in the email." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();

  const { data: referral, error: referralError } = await admin
    .from("referrals")
    .select("id, referrer_user_id, referred_user_id, referred_username")
    .eq("id", referralId)
    .maybeSingle();

  if (referralError) {
    return NextResponse.json({ error: referralError.message }, { status: 500 });
  }

  if (!referral) {
    return NextResponse.json({ error: "Referral not found." }, { status: 404 });
  }

  const { data: referrerProfile } = await admin
    .from("profiles")
    .select("user_id, username, email")
    .eq("user_id", referral.referrer_user_id)
    .maybeSingle();

  const referrerEmail = (referrerProfile?.email as string) || "";

  if (!referrerEmail) {
    return NextResponse.json(
      { error: "The referrer has no email on their profile." },
      { status: 400 }
    );
  }

  let playerProfile: { username?: string; email?: string } | null = null;

  if (referral.referred_user_id) {
    const { data } = await admin
      .from("profiles")
      .select("username, email")
      .eq("user_id", referral.referred_user_id)
      .maybeSingle();

    playerProfile = data;
  }

  const playerName = playerProfile?.username || referral.referred_username;
  const playerEmail = playerProfile?.email || referral.referred_username;
  const referrerName = (referrerProfile?.username as string) || "there";

  const transporter = getTransporter();

  if (!transporter) {
    return NextResponse.json(
      { error: "Email is not configured on the server." },
      { status: 500 }
    );
  }

  const { subject, html, text } = referralLoadedEmail({
    referrerName,
    playerName,
    playerEmail,
    password: includePassword ? password : null,
  });

  try {
    const info = await transporter.sendMail({
      from: getMailFrom(),
      to: referrerEmail,
      replyTo: getSupportEmail(),
      subject,
      html,
      text,
    });

    if (info.rejected && info.rejected.length > 0) {
      return NextResponse.json(
        { error: "The email provider rejected the message." },
        { status: 500 }
      );
    }
  } catch (err) {
    console.error("[referral-email] send failed:", err);
    return NextResponse.json(
      { error: "Unable to send the email right now. Please try again." },
      { status: 500 }
    );
  }

  console.log(
    `[referral-email] sent to ${referrerEmail} for referral ${referralId} by admin ${profile.username}`
  );

  return NextResponse.json({ ok: true, sentTo: referrerEmail });
}
