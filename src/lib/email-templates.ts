import { getSupportEmail } from "@/lib/mailer";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://bluewhaleslots.com").replace(/\/+$/, "");

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

type ShellOptions = {
  preheader: string;
  heading: string;
  intro: string;
  buttonLabel: string;
  buttonUrl: string;
  afterButton?: string;
  footnote?: string;
};

/** Shared dark-ocean layout for every Blue Whale Casino account email. */
function renderEmail(options: ShellOptions): string {
  const support = escapeHtml(getSupportEmail());
  const logo = `${SITE_URL}/logo.png`;
  const home = escapeHtml(SITE_URL);
  return `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="x-apple-disable-message-reformatting" />
  <title>${escapeHtml(options.heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#020812;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
  <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${escapeHtml(options.preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#020812;background-image:linear-gradient(160deg,#04293c 0%,#020812 60%);padding:32px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background-color:#041423;border:1px solid #16406b;border-radius:18px;overflow:hidden;">
          <tr>
            <td align="center" style="padding:34px 32px 8px 32px;">
              <img src="${logo}" width="84" height="84" alt="Blue Whale Casino" style="display:block;border-radius:50%;border:2px solid #eab83f;" />
              <div style="margin-top:14px;font-family:Arial,Helvetica,sans-serif;font-size:24px;line-height:30px;font-weight:bold;letter-spacing:0.3px;">
                <span style="color:#86e6fc;">Blue Whale</span> <span style="color:#f7d36e;">Casino</span>
              </div>
              <div style="margin-top:4px;font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:3px;color:#ffe6a3;text-transform:uppercase;">Dive. Play. Win Big</div>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:26px 32px 0 32px;">
              <h1 style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:24px;line-height:32px;color:#ffffff;font-weight:bold;">${escapeHtml(options.heading)}</h1>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:16px 36px 0 36px;">
              <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#cbd5e1;">${options.intro}</p>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:28px 32px 6px 32px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center" bgcolor="#f7d36e" style="border-radius:12px;">
                    <a href="${escapeHtml(options.buttonUrl)}" target="_blank" style="display:inline-block;padding:15px 38px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#041423;text-decoration:none;border-radius:12px;">${escapeHtml(options.buttonLabel)}</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:18px 36px 0 36px;">
              <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:19px;color:#64748b;">If the button does not work, copy and paste this link into your browser:<br />
                <a href="${escapeHtml(options.buttonUrl)}" target="_blank" style="color:#45d3f2;word-break:break-all;">${escapeHtml(options.buttonUrl)}</a>
              </p>
            </td>
          </tr>
          ${
            options.afterButton
              ? `<tr><td align="center" style="padding:20px 36px 0 36px;"><p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:21px;color:#94a3b8;">${options.afterButton}</p></td></tr>`
              : ""
          }
          <tr>
            <td style="padding:28px 32px 0 32px;">
              <div style="height:1px;background-color:#16406b;line-height:1px;font-size:1px;">&nbsp;</div>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:18px 32px 30px 32px;">
              <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:20px;color:#64748b;">
                Need help? Contact us at <a href="mailto:${support}" style="color:#86e6fc;text-decoration:none;">${support}</a><br />
                <a href="${home}" target="_blank" style="color:#64748b;text-decoration:underline;">${escapeHtml(SITE_URL.replace(/^https?:\/\//, ""))}</a>
              </p>
            </td>
          </tr>
        </table>
        <p style="margin:18px 0 0 0;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:17px;color:#475569;">
          ${escapeHtml(options.footnote || "You received this email because you signed up at Blue Whale Casino.")}
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function confirmSignupEmail(username: string, confirmUrl: string) {
  const name = username?.trim() || "there";
  const intro = `Hi ${escapeHtml(name)}, welcome aboard! Thank you for signing up at Blue Whale Casino. Tap the button below to verify your email address and activate your account.`;
  const subject = "Confirm your email — Blue Whale Casino";
  const html = renderEmail({
    preheader: "Verify your email to activate your Blue Whale Casino account.",
    heading: "Welcome to Blue Whale Casino! 🐋",
    intro,
    buttonLabel: "Verify my email",
    buttonUrl: confirmUrl,
    afterButton: "If you did not create this account, you can safely ignore this email.",
    footnote: "This confirmation link was requested from bluewhaleslots.com.",
  });
  const text = [
    `Welcome to Blue Whale Casino, ${name}!`,
    "",
    "Thank you for signing up. Please open the link below to verify your email address and activate your account:",
    confirmUrl,
    "",
    "If you did not create this account, you can safely ignore this email.",
    "",
    "Blue Whale Casino — bluewhaleslots.com",
    `Support: ${getSupportEmail()}`,
  ].join("\n");
  return { subject, html, text };
}

/**
 * First-time password email for accounts that have never signed in
 * (e.g. the owner's admin login created by the site operator).
 */
export function setPasswordEmail(username: string, setUrl: string) {
  const name = username?.trim() || "there";
  const intro = `Hi ${escapeHtml(name)}, your Blue Whale Casino account is ready. Tap the button below to choose your password, then sign in with your email address.`;
  const subject = "Set your password — Blue Whale Casino";
  const html = renderEmail({
    preheader: "Choose your password to sign in to Blue Whale Casino.",
    heading: "Welcome to Blue Whale Casino! 🐋",
    intro,
    buttonLabel: "Set my password",
    buttonUrl: setUrl,
    afterButton: "This link is personal to you — please don't forward it. If you weren't expecting this email, you can safely ignore it.",
    footnote: "This account was created for bluewhaleslots.com.",
  });
  const text = [
    `Welcome to Blue Whale Casino, ${name}!`,
    "",
    "Your account is ready. Open the link below to choose your password, then sign in with your email address:",
    setUrl,
    "",
    "This link is personal to you — please don't forward it.",
    "",
    "Blue Whale Casino — bluewhaleslots.com",
    `Support: ${getSupportEmail()}`,
  ].join("\n");
  return { subject, html, text };
}

/**
 * Sent to a referrer's Gmail when a player signs up through their
 * referral link. With `password` provided the email includes the new
 * player's login details; without it, it only announces that the
 * account was loaded.
 */
export function referralLoadedEmail(options: {
  referrerName: string;
  playerName: string;
  playerEmail: string;
  password?: string | null;
}) {
  const name = options.referrerName?.trim() || "there";
  const player = options.playerName?.trim() || "Your referred player";
  const withCredentials = Boolean(options.password);

  const subject = `${player}'s account is loaded — Blue Whale Casino`;

  const intro = withCredentials
    ? `Hi ${escapeHtml(name)}, great news — the account for your referral <strong>${escapeHtml(player)}</strong> has been loaded on Blue Whale Casino. Their login details are below:<br/><br/>Account: <strong>${escapeHtml(options.playerEmail)}</strong><br/>Password: <strong>${escapeHtml(options.password as string)}</strong>`
    : `Hi ${escapeHtml(name)}, great news — the account for your referral <strong>${escapeHtml(player)}</strong> has been loaded on Blue Whale Casino.<br/><br/>Account: <strong>${escapeHtml(options.playerEmail)}</strong>`;

  const html = renderEmail({
    preheader: `${player}'s account is loaded.`,
    heading: "Account loaded 🎉",
    intro,
    buttonLabel: "Open Blue Whale Casino",
    buttonUrl: `${SITE_URL}/`,
    afterButton: withCredentials
      ? "Please keep these login details private — they belong to your referred player. Referral bonus will be added after their first deposit."
      : "Referral bonus will be added after the first deposit of your referred player.",
    footnote: "You received this email because you referred a player to Blue Whale Casino.",
  });

  const text = [
    `Hi ${name},`,
    "",
    `Your referral ${player} has just created their Blue Whale Casino account.`,
    "",
    `Account: ${options.playerEmail}`,
    ...(withCredentials ? [`Password: ${options.password as string}`] : []),
    "",
    withCredentials
      ? "Please keep these login details private — they belong to your referred player."
      : "",
    "Referral bonus will be added after the first deposit of your referred player.",
    "",
    SITE_URL,
    `Support: ${getSupportEmail()}`,
  ]
    .filter((line) => line !== "")
    .join("\n");

  return { subject, html, text };
}

/**
 * Sent to a customer when an admin / sub-agent adds or updates their
 * game login details. Never contains the login ID or password itself —
 * the customer taps through to the Login Details page to view them.
 */
export function loginDetailsEmail(options: {
  username: string;
  gameName: string;
  updated?: boolean;
}) {
  const name = options.username?.trim() || "there";
  const game = options.gameName?.trim() || "game";
  const updated = Boolean(options.updated);

  const subject = updated
    ? `Your ${game} login details were updated — Blue Whale Casino`
    : `Your ${game} login details are ready — Blue Whale Casino`;

  const intro = updated
    ? `Hi ${escapeHtml(name)}, your <strong>${escapeHtml(game)}</strong> login details have been updated. Sign in to Blue Whale Casino and open Login Details to see your new ID and password.`
    : `Hi ${escapeHtml(name)}, your <strong>${escapeHtml(game)}</strong> login details are ready. Sign in to Blue Whale Casino and open Login Details to see your ID and password.`;

  const html = renderEmail({
    preheader: updated ? "Your login details were updated." : "Your login details are ready.",
    heading: updated ? "Login details updated 🔐" : "Login details ready 🔐",
    intro,
    buttonLabel: "View my login details",
    buttonUrl: `${SITE_URL}/login-details`,
    afterButton:
      "For your security, your login ID and password are never included in this email — always view them after signing in to your account.",
    footnote: "You received this email because your account at Blue Whale Casino was updated.",
  });

  const text = [
    `Hi ${name},`,
    "",
    updated
      ? `Your ${game} login details have been updated.`
      : `Your ${game} login details are ready.`,
    "Sign in to Blue Whale Casino and open Login Details to see your ID and password:",
    `${SITE_URL}/login-details`,
    "",
    "For your security, your login ID and password are never included in this email.",
    "",
    "Blue Whale Casino — bluewhaleslots.com",
    `Support: ${getSupportEmail()}`,
  ].join("\n");

  return { subject, html, text };
}

export function resetPasswordEmail(username: string, resetUrl: string) {
  const name = username?.trim() || "there";
  const intro = `Hi ${escapeHtml(name)}, we received a request to reset the password for your Blue Whale Casino account. Tap the button below to choose a new password.`;
  const subject = "Reset your password — Blue Whale Casino";
  const html = renderEmail({
    preheader: "Reset the password for your Blue Whale Casino account.",
    heading: "Reset your password",
    intro,
    buttonLabel: "Reset my password",
    buttonUrl: resetUrl,
    afterButton: "This link will expire soon. If you did not ask to reset your password, you can safely ignore this email — your password will stay the same.",
    footnote: "This password reset was requested from bluewhaleslots.com.",
  });
  const text = [
    `Hi ${name},`,
    "",
    "We received a request to reset the password for your Blue Whale Casino account. Open the link below to choose a new password:",
    resetUrl,
    "",
    "If you did not ask to reset your password, you can safely ignore this email.",
    "",
    "Blue Whale Casino — bluewhaleslots.com",
    `Support: ${getSupportEmail()}`,
  ].join("\n");
  return { subject, html, text };
}
