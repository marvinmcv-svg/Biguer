/* Public backend config. The Supabase publishable key is designed to be public (RLS limits it).
 * Leave supabaseUrl empty until the project exists: the site then sends orders straight to WhatsApp. */
(function (root) {
  const CONFIG = {
    supabaseUrl: "",
    supabaseKey: "",
    siteUrl: "https://biguer.vercel.app",
  };
  if (typeof module === "object" && module.exports) module.exports = CONFIG;
  else root.BIGUER_CONFIG = CONFIG;
})(typeof self !== "undefined" ? self : this);
