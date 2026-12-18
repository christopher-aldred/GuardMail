/**
 * English (base) translations. This is the source of truth — every other
 * language file mirrors these keys. Missing keys in other languages fall
 * back to the English value.
 */
export const en = {
  common: {
    loading: "Loading…",
    failedToLoad: "Failed to load",
    failedToSave: "Failed to save",
    save: "Save",
    saved: "Saved.",
    cancel: "Cancel",
    delete: "Delete",
    dismiss: "Dismiss",
    copy: "Copy",
    copied: "Copied",
    backToLogin: "Back to login",
    needHelp: "Need help?",
    emailAddress: "Email",
  },

  brand: {
    name: "AI Guard Mail",
    tagline: "AI Guard Mail — Secure AI agent email with LLM Guard protection",
  },

  nav: {
    docs: "Docs",
    guides: "Guides",
    security: "Security",
    login: "Log in",
    getStarted: "Get started",
    toggleMenu: "Toggle navigation menu",
    logout: "Log out",
  },

  footer: {
    contact: "Contact us",
    privacy: "Privacy Policy",
    terms: "Terms of Service",
    smithery: "Smithery",
  },

  languageSwitcher: {
    label: "Language",
    ariaLabel: "Change language",
  },

  landing: {
    badge: "The Safest Way to Give AI Agents an Inbox",
    heroTitle: "AI Guard Mail",
    heroSubtitle:
      "Free dedicated email address with enterprise-grade protection. Every email is analysed using AI-powered security to stop prompt injections, jailbreaks and malicious attachments before they reach your model.",
    createMailbox: "Create your mailbox",
    addToAgent: "Add to your AI agent",
    features: {
      llmGuardTitle: "LLM Guard Protection",
      llmGuardDesc:
        "Every email field — from, to, subject, body, attachments — scanned for prompt injection, jailbreak attempts, and toxicity.",
      clamavTitle: "ClamAV Scanning",
      clamavDesc:
        "All inbound attachments scanned for viruses and malware before reaching your inbox.",
      spamTitle: "Spam Filtering",
      spamDesc: "Configurable keyword rules, allow/block lists, and sensitivity levels per user.",
      mcpTitle: "MCP Server",
      mcpDesc: "Connect AI agents directly to your mailbox via the Model Context Protocol.",
      customAddressTitle: "Custom Email Address",
      customAddressDesc: "Get your own @aiguard.email address with full send and receive support.",
      quarantineTitle: "Quarantine System",
      quarantineDesc:
        "Suspicious emails are quarantined, not delivered — you decide what to release.",
    },
    comingSoon: "Coming soon",
    pricingTitle: "Simple pricing",
    pricingSubtitle:
      "Start free. Upgrade when your AI agents need more volume. Pricing is a simple per-1,000-email rate, capped at each tier’s monthly allowance.",
    available: "Available",
    redirecting: "Redirecting…",
    subscribe: "Subscribe",
    contactSupport: "Contact support",
    pricingFootnote:
      "Start free, upgrade when you need more. For the Custom plan, email",
    mcpTitle: "Connect your AI Agent",
    mcpSubtitle:
      "Add Guard Mail to Open Claw, Hermes, Claude, or any MCP-compatible agent.",
    mcpServerUrl: "MCP Server URL",
    apiKeyRequired: "API Key (required for authentication)",
    apiKeyHelpBefore: "Generate an API key from",
    apiKeyHelpLink: "the API section",
    apiKeyHelpAfter: "after registering, then pass it as the",
    mcpClientConfig: "MCP client config (JSON)",
    oauthSetup: "Add AI Guard Mail to an MCP client that supports OAuth.",
    oauthHeading: "Sign in with OAuth",
    oauthHelp: "Add the server URL to your client, then sign in to GuardMail and approve the requested mailbox permissions.",
    oauthDocs: "Read the connection guide",
    availableMcpTools: "Available MCP Tools",
    mcpTools: {
      register_user: "Create a new mailbox",
      send_email: "Send scanned email",
      list_inbox: "View inbox emails",
      list_spam: "View spam emails",
      list_quarantine: "View quarantined emails",
      get_email: "Get email details + scan report",
      update_spam_settings: "Configure spam filter",
    },
    getApiKey: "Get your API key →",
    needHelpEmail: "Need help? Email",
  },

  tiers: {
    free: "Free",
    hobby: "Hobby",
    pro: "Pro",
    custom: "Custom",
    freeBlurb: "Perfect for trying out secure AI-agent email.",
    hobbyBlurb: "For makers sending and receiving more than the free allowance.",
    proBlurb: "For side-projects and personal automation that sends more.",
    customBlurb: "Volume, SLAs, and custom security policies.",
    contactUs: "Contact us",
  },

  auth: {
    loginTitle: "Log in",
    loginFailed: "Login failed",
    loggingIn: "Logging in…",
    usernameOrEmail: "Username or email",
    password: "Password",
    forgotPassword: "Forgot password?",
    noAccount: "No account?",
    register: "Register",
    registerTitle: "Create your account",
    registerFailed: "Registration failed",
    creatingAccount: "Creating account…",
    usernameMin: "Username (min 3 chars)",
    yourExistingEmail: "Your existing email",
    passwordMin: "Password (min 8 chars)",
    alreadyHaveAccount: "Already have an account?",
    signUpFreeNote:
      "You’re signing up for the Free plan — 3,000 emails/mo, 100/day. Upgrade to Hobby or Pro anytime.",
    signUpUpgradeNote:
      "You’re signing up for Free, then upgrading to {tier} ({price}) after checkout.",
    forgotTitle: "Forgot password?",
    forgotPrompt: "Enter your email and we'll send you a reset link.",
    forgotSent:
      "If an account exists for {email}, a reset link has been sent.",
    sending: "Sending…",
    sendResetLink: "Send reset link",
    remembered: "Remembered?",
    resetTitle: "Reset password",
    resetSuccess: "Password reset successfully. Redirecting to login…",
    resetToken: "Reset token",
    newPassword: "New password (min 8 chars)",
    resetting: "Resetting…",
    resetPassword: "Reset password",
    verifyTitle: "Verifying your email…",
    verifySuccessTitle: "Email verified!",
    verifyFailedTitle: "Verification failed",
    verifyNoToken: "No verification token was provided in the link.",
    verifyFailed: "Verification failed.",
    continueLogin: "Continue to log in",
    backToHome: "Back to home",
  },

  contact: {
    title: "Contact us | Guard Mail",
    heading: "Contact us",
    subtitle:
      "Questions about Guard Mail, your account, security, or working with us? We read every message and reply as quickly as we can.",
    supportLabel: "Support",
    supportDesc: "Account, billing & technical help",
    salesLabel: "Sales & partnerships",
    salesDesc: "Custom tiers, SLAs & integrations",
    name: "Name",
    namePlaceholder: "Your name",
    emailField: "Email",
    emailPlaceholder: "you@example.com",
    subject: "Subject",
    subjectPlaceholder: "How can we help?",
    message: "Message",
    messagePlaceholder: "Tell us a bit more…",
    sendMessage: "Send us a message",
    send: "Send message",
    sending: "Sending…",
    thanksTitle: "Thanks — your message has been sent.",
    thanksBody: "We'll get back to you shortly. Need urgent help? Email us directly at",
    preferEmail: "Prefer email? Reach us directly at",
    fillAll: "Please fill in all fields before sending.",
    invalidEmail: "Please enter a valid email address.",
    success: "Thanks! Your message has been sent — we'll get back to you shortly.",
    submitFailed: "Submission failed. Please try again or email us directly at",
    networkError: "Could not submit the form. Please email us directly at",
  },

  app: {
    inbox: "Inbox",
    scanning: "Scanning",
    sent: "Sent",
    compose: "Compose",
    spam: "Spam",
    quarantine: "Quarantine",
    settings: "Settings",
    api: "API",
    admin: "Admin",
    docs: "Docs",
  },

  inbox: {
    paymentSuccess:
      "Payment successful — your subscription is now active. It may take a moment for your plan to update.",
  },

  scanning: {
    description:
      "Emails awaiting security scans. Once cleared, they move to your inbox. Emails here are not accessible to AI agents.",
  },

  quarantine: {
    description: "Emails blocked by LLM Guard or ClamAV.",
  },

  email: {
    noEmails: "No emails here.",
    noSubject: "(no subject)",
    from: "From",
    to: "To",
    emptyMessage: "(empty message)",
    pendingScan: "Pending scan",
    scanning: "Scanning…",
    notScanned: "Not scanned",
    scanResults: "Security Scan Results",
    attachments: "Attachments",
    bytes: "bytes",
    moveToInbox: "Move to Inbox",
    unknown: "unknown",
  },

  compose: {
    title: "✏️ Compose",
    to: "To (comma-separated emails)",
    subject: "Subject",
    body: "Body",
    attachments: "Attachments",
    attachmentLimit: "exceeds the {mb} MB attachment limit",
    couldNotRead: "Could not read",
    sending: "Sending…",
    send: "Send",
    failedToSend: "Failed to send",
    remove: "Remove",
  },

  settings: {
    title: "Settings",
    checkoutCancelled:
      "Checkout was cancelled — you’re still on your current plan. You can subscribe any time from the options below.",
    nav: {
      subscription: "Subscription",
      referral: "Referrals",
      domain: "Domain",
      security: "Security",
      spam: "Spam",
      danger: "Danger zone",
    },
  },

  referral: {
    title: "Refer a friend, get Hobby free",
    description:
      "Share your personal link. When someone signs up with it and verifies their email, you earn 3 months of the Hobby plan for free — stacked on top of any reward you already have.",
    yourLink: "Your referral link",
    code: "Code",
    signups: "Sign-ups via your link",
    verified: "Verified referrals",
    rewardLine:
      "{days} days of Hobby per verified referral ({months} months). Stacks with every success.",
    hobbyActiveUntil: "Hobby reward active until {until}",
    abuseNote:
      "To keep it fair, the scheme is limited to {max} accounts per IP address.",
    failedToLoad: "Failed to load referral info",
  },

  subscription: {
    title: "Subscription",
    planSuffix: "plan",
    failedToLoad: "Failed to load subscription",
    verifyEmailTitle: "Verify your email address.",
    verifyEmailBody:
      "Your account isn’t verified yet, so sending is capped at {limit} sent emails in total. Verify to unlock your plan’s full limits.",
    verifyEmailBodyGeneric:
      "Your account isn’t verified yet, so sending is capped at a reduced limit. Verify to unlock your plan’s full limits.",
    resendSent: "Verification email sent — check your inbox (and spam folder).",
    resend: "Resend verification email",
    youAreOnPlan: "You are on the {name} plan.",
    unverifiedCapped: "Unverified — capped at {limit} sent emails in total.",
    unlimitedMonthly: "Unlimited monthly volume.",
    monthlyOutbound: "{count} outbound emails / month.",
    noDailyCap: "No daily cap.",
    dailyOutbound: "{count} emails / day.",
    unverifiedLimit: "Unverified sending limit (lifetime)",
    thisMonth: "This month",
    today: "Today",
    comingSoon: "Coming soon",
    subscribeTo: "Subscribe to {tier}",
    manageBilling: "Manage billing",
    customNote: "To discuss the Custom plan, email",
  },

  securitySettings: {
    title: "Security Settings",
    scanOutbound: "Scan outbound email with LLM Guard",
    scanOutboundDesc:
      "When enabled, every email you send is scanned for prompt injection, jailbreak attempts, and toxicity before delivery. Disabling this only affects outbound mail — incoming mail is always scanned before it reaches your inbox.",
    warning:
      "⚠️ Outbound emails will no longer be checked for prompt-injection payloads before being sent. An agent could relay an injection to a third party. Re-enable this for maximum safety.",
  },

  spamFilter: {
    title: "Spam Filter Settings",
    enable: "Enable spam filtering",
    sensitivity: "Sensitivity",
    low: "Low",
    medium: "Medium",
    high: "High",
    custom: "Custom",
    allowlist: "Allowlist (comma-separated emails)",
    blocklist: "Blocklist (comma-separated emails)",
  },

  apiKey: {
    title: "MCP API Key",
    help: "Use this key in the x-api-key header when connecting AI agents via the MCP server.",
    failedToLoad: "Failed to load API key",
    failedToRegenerate: "Failed to regenerate",
    generate: "Generate API key",
    copied: "Copied to clipboard",
    exampleConfig: "Example — MCP client config:",
  },

  domain: {
    title: "Custom Domain",
    statusPending: "pending",
    statusVerified: "verified",
    statusRejected: "rejected",
    notAvailable:
      "Custom domains are available on the Hobby, Pro, and Custom plans. Your current plan is {tier}.",
    upgradePrompt:
      "Upgrade to send and receive mail from your own domain (e.g. you@yourdomain.com).",
    description:
      "Send and receive mail from yourname@yourdomain.com instead of the default domain. We verify ownership through DNS records.",
    failedToLoad: "Failed to load custom domain",
    enterDomain: "Enter a domain (e.g. example.com)",
    registeredNotice:
      "Domain registered. Publish the DNS records below, then click “Verify now”.",
    failedToAssociate: "Failed to associate domain",
    verifiedNotice: "Domain verified! Your email address is now {domain}.",
    verifyFailed: "Verification failed. Double-check the DNS records and try again.",
    stillPending: "Still pending. Make sure the DNS records are published, then try again.",
    verifyCheckFailed: "Verification check failed",
    removeConfirm:
      "Remove your custom domain? Your address will revert to the default domain.",
    failedToRemove: "Failed to remove domain",
    verifyNow: "Verify now",
    addDomain: "Add domain",
    adding: "Adding…",
    verifiedLine: "Verified — your email address is now",
    publishRecords: "Publish these DNS records at your domain registrar:",
    type: "Type",
    name: "Name",
    value: "Value",
  },

  deleteAccount: {
    title: "Delete account",
    description:
      "Permanently delete your account and all associated emails, settings, and data. This action cannot be undone.",
    deleteButton: "Delete my account",
    enterPassword: "Enter your password to confirm",
    enterPasswordError: "Enter your password to confirm.",
    confirm: "Confirm deletion",
    deleting: "Deleting…",
    failed: "Failed to delete account",
  },

  admin: {
    title: "Admin Dashboard",
    loadingStats: "Loading stats…",
    userAccounts: "User accounts",
    userAccountsSub: "All registered accounts — click to view",
    uniqueLogins: "Unique logins (24h)",
    uniqueLoginsSub: "Distinct users who signed in in the past 24 hours",
    failedDisable: "Failed to disable user",
    failedEnable: "Failed to enable user",
    failedDelete: "Failed to delete user",
  },

  securityBadge: {
    pending: "Pending",
    safe: "Safe",
    flagged: "Flagged",
  },

  legal: {
    privacyTitle: "Privacy Policy",
    termsTitle: "Terms of Service",
    englishOnlyNote:
      "This document is provided in English. Translations of the full legal text may be added in the future.",
  },

  docs: {
    englishOnlyNote:
      "This documentation is provided in English. Interface controls and navigation are available in your selected language; the full guide text below remains in English for technical accuracy.",
  },
} as const;

export type TranslationDict = typeof en;
