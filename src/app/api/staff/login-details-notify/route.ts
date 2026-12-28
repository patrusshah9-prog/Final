import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/supabase/authz";
import { getCurrentSubAgent, subAgentHasPermission } from "@/lib/supabase/subAgentAuth";
import { getTransporter, getMailFrom, getSupportEmail } from "@/lib/mailer";
import { loginDetailsEmail } from "@/lib/email-templates";

/**
 * Tells a customer their game login details were added or updated:
 * writes the in-app notification and emails them.
 *
 * POST { user_id, game_name, updated? }
 *
 * Reachable by admins and by enabled sub-agents with manage_submissions
 * (the same roles that can open the login-details screen). Runs with the
 * service-role client so sub-agents without manage_notifications still
 * get a successful notification. Neither the notification nor the email
 * ever contains the login ID or password — the email links to /login-details.
 */
export async function POST(request: Request) {
  const profile = await getCurrentProfile();
  const isAdmin = Boolean(profile && profile.role === "admin");

  let isAllowedSubAgent = false;
  if (!isAdmin) {
    const agent = await getCurrentSubAgent();
    isAllowedSubAgent = subAgentHasPermission(agent, "manage_submissions");
  }

  if (!isAdmin && !isAllowedSubAgent) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: { user_id?: string; game_name?: string; updated?: boolean };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const userId = typeof body.user_id === "string" ? body.user_id : "";
  const gameName = typeof body.game_name === "string" ? body.game_name.trim() : "";
  const updated = Boolean(body.updated);

  if (!userId || !gameName) {
    return NextResponse.json(
      { error: "Missing user or game name." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();

  const { data: customer, error: customerError } = await admin
    .from("profiles")
    .select("username, email")
    .eq("user_id", userId)
    .maybeSingle();

  if (customerError) {
    return NextResponse.json({ error: customerError.message }, { status: 500 });
  }

  if (!customer) {
    return NextResponse.json({ error: "Customer not found." }, { status: 404 });
  }

  // 1) In-app notification (service role — bypasses role write policies).
  const title = updated ? "Login Details Updated 🔐" : "Login Details Ready 🔐";
  const message = updated
    ? `🎮 ${gameName}\nYour login details have been updated. Check Login Details for your new ID and password.`
    : `🎮 ${gameName}\nYour login details are ready. Check Login Details for your ID and password.`;

  const { error: notifyError } = await admin.from("notifications").insert({
    user_id: userId,
    title,
    message,
  });

  const notified = !notifyError;
  if (notifyError) {
    console.error("[login-details-notify] notification insert failed:", notifyError);
  }

  // 2) Email the customer.
  const to = (customer.email as string) || "";
  let emailed = false;

  if (!to) {
    console.warn("[login-details-notify] customer has no email:", userId);
  } else if (!getTransporter()) {
    console.error("[login-details-notify] SMTP not configured");
  } else {
    try {
      const { subject, html, text } = loginDetailsEmail({
        username: (customer.username as string) || "",
        gameName,
        updated,
      });

      const info = await getTransporter()!.sendMail({
        from: getMailFrom(),
        to,
        replyTo: getSupportEmail(),
        subject,
        html,
        text,
      });

      emailed = !(info.rejected && info.rejected.length > 0);
      if (!emailed) {
        console.error("[login-details-notify] email rejected:", info.rejected);
      }
    } catch (err) {
      console.error("[login-details-notify] email failed:", err);
    }
  }

  if (!notified && !emailed) {
    return NextResponse.json(
      { error: "Could not notify the customer (in-app notification and email both failed)." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, notified, emailed, sentTo: emailed ? to : null });
}
