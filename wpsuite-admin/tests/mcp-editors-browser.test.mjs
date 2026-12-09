// Run against the Hub's build-wp output. All WordPress and AWS responses are local fixtures.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { chromium, expect } from "@playwright/test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const output = resolve(process.argv[2]);
const require = createRequire(import.meta.url);
const vendors = {
  "/react.js": resolve(dirname(require.resolve("react/package.json")), "umd/react.production.min.js"),
  "/react-dom.js": resolve(dirname(require.resolve("react-dom/package.json")), "umd/react-dom.production.min.js"),
  "/mantine.js": resolve(root, "../wpsuite-mantine-vendor/dist/mantine-vendor.min.js"),
  "/mantine.css": resolve(root, "../wpsuite-mantine-vendor/dist/mantine-vendor.css"),
  "/admin.css": resolve(output, "admin.css"),
};
const wordpressFormsCss = process.env.WPSUITE_TEST_WORDPRESS_FORMS_CSS
  ? await readFile(process.env.WPSUITE_TEST_WORDPRESS_FORMS_CSS, "utf8")
  : 'input[type="checkbox"] { width: 1rem; height: 1rem; min-width: 1rem; } input[type="checkbox"]:disabled { opacity: .7; }';
const jsx = await build({ stdin: { contents: "window.ReactJSXRuntime = require('react/jsx-runtime')", resolveDir: root },
  write: false, bundle: true, define: { "process.env.NODE_ENV": '"production"' },
  plugins: [{ name: "shared-react", setup(builder) {
    builder.onResolve({ filter: /^react$/ }, () => ({ path: "react", namespace: "shared" }));
    builder.onLoad({ filter: /.*/, namespace: "shared" }, () => ({ contents: "module.exports = window.React;" }));
  } }] });
const browser = await chromium.launch();
const page = await browser.newPage();
page.setDefaultTimeout(7000);
try {
  const errors = [];
  page.on("pageerror", error => { errors.push(error.message); console.error(error); });
  const adminWrites = [];
  const legacyTunnel = "https://tunnel-service.gateway.unified-0.internal.api.openai.org/v1/mcp/tunnel_fixture";
  const settings = { group_roles: { Staff: "publisher" }, clients: [], oauth_resource_uri: legacyTunnel, enforce_scopes: true,
    unknown_client_policy: "deny", approval_ttl_seconds: 900, identity_provider: { prefer_manual: false, manual: { region: "", user_pool_id: "" } } };
  await page.addInitScript(() => {
    window.WpSuite = { view: "settings", plugins: {}, nonce: "test-nonce", siteSettings: { workspaceId: "workspace", siteId: "site", siteKey: "fixture-key", workspaceApiMode: "workspace",
      platformApiBaseUrl: "https://fixture.test/platform", platformConfigUrl: "https://fixture.test/config.json" } };
    window.jQuery = () => {};
    window.wp = { i18n: { __: s => s, _n: (one, many, amount) => amount === 1 ? one : many,
      sprintf: (s, ...values) => s.replace(/%(?:\d+\$)?[sd]/g, () => values.shift()) }, components: {} };
    window.smartcloudMcpEditors = { adminEndpoint: "/wp-json/access", answersAvailable: true };
    const scenario = new URLSearchParams(location.search).get("plugins");
    if (scenario === "answers-only") {
      window.smartcloudMcpEditors.adminEndpoint = null;
      window.smartcloudMcpEditors.commerceActive = false;
      window.smartcloudMcpEditors.missingProducts = { "ai-editing": { product: "Agent Composer", state: "not_installed", message: "Review and install in WordPress.",
        action: { label: "Install AI Editing", url: "/wp-admin/plugin-install.php" } } };
    } else if (scenario === "composer-only") {
      window.smartcloudMcpEditors.answersAvailable = null;
      window.smartcloudMcpEditors.missingProducts = { answers: { product: "AI Kit", state: "inactive", message: "Installed but inactive.",
        action: { label: "Manage plugin", url: "/wp-admin/plugins.php" } } };
    }
    window.calls = [];
    const flowFixture = new URLSearchParams(location.search).has("flow");
    if (flowFixture) window.smartcloudFlowCatalogAdapter = { list: async (kind, workspaceId, siteId) => {
      window.calls.push({ method: "flow", kind, workspaceId, siteId });
      return [{ kind, title: "Inquiry integration", description: "Notifies the team." }];
    } };
    const policies = {};
    const binding = { deploymentId: "deployment", siteId: "site", userPoolId: "pool", stripeAccountId: "account", mode: "test" };
    const emptyMappings = new URLSearchParams(location.search).has("empty-mappings");
    let savedPolicy = null;
    window.smartcloudAnswersMcpAdapter = {
      commerce: {
        siteContext: async () => ({ plugins: { commerce: true, gatey: true }, accountId: "workspace", siteId: "site",
          transport: { enrolled: true, commerceKnowledgeAccessSupported: true }, taxonomies: [], terms: [] }),
        fetchCommerceKnowledgeAccess: async () => ({ capabilityVersion: 1, configured: true, binding, policy: savedPolicy, eTag: emptyMappings && !savedPolicy ? null : "revision1" }),
        fetchAppliedCommerceAccess: async () => ({ ...binding, featureMappings: emptyMappings ? [] : [{ feature: "Gold membership", group: "commerce-gold" }] }),
        searchPosts: async () => [], matchingCommerceBinding: (a, b) => a.siteId === b.siteId, policyUsesAvailableGroups: () => true,
        audienceValue: a => typeof a === "string" ? a : "group:" + a.group, parseAudience: v => v.startsWith("group:") ? { group: v.slice(6) } : v,
        saveCommerceKnowledgeAccess: async (policy, etag, expected) => { savedPolicy = policy; window.calls.push({ method: "audience", policy, etag, expected }); },
      },
      context: () => "local", classifyError: () => "error",
      request: async (path, method, body) => {
        window.calls.push({ path, method, body });
        const state = policies[path] ??= { configured: true, commerceReady: true, supportsStructuredFields: true, supportsSharedKnowledge: true,
          supportsFlowCatalog: flowFixture, resource: "https://example.test/mcp",
          eTag: "revision1", binding: { workspaceId: "workspace", siteId: "site", profile: "default", environment: "test" },
          policy: { enabled: new URLSearchParams(location.search).has("previously-on"), audience: "public-content", operations: ["answers.metadata.read", "answers.tools.read"], tools: ["structured-content:lookup"] } };
        if (body) { state.policy = body.policy; state.eTag = "revision2"; }
        return structuredClone(state);
      },
      publicOrigin: async () => "https://example.test",
      tools: async () => ({ tools: [{ id: "structured-content:lookup", label: "Look up a record", readOnly: true }], choicesByType: { clinic: ["name", "price"] } }),
    };
  });
  await page.route("https://fixture.test/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/wp-admin/admin.php") {
      const delegate = route.request().url().includes("delegate=1");
      return route.fulfill({ contentType: "text/html; charset=utf-8", body: '<link rel="stylesheet" href="/forms.css"><link rel="stylesheet" href="/admin.css"><link rel="stylesheet" href="/mantine.css"><div id="smartcloud-wpsuite-admin" '+(delegate ? "data-mcp-access" : "")+'></div>'+["react", "react-dom", "jsx", "mantine", "admin"].map(name => '<script src="/'+name+'.js"></script>').join("") });
    }
    if (path === "/forms.css") return route.fulfill({ contentType: "text/css; charset=utf-8", body: wordpressFormsCss });
    if (path === "/platform/workspace/workspace/site/site/settings") {
      assert.equal(route.request().headers()["x-site-key"], "fixture-key");
      const scenario = new URL(page.url()).searchParams.get("plan");
      if (scenario === "timeout") return route.fulfill({ status: 503 });
      return route.fulfill({ json: { site: { workspaceId: "workspace", siteId: "site",
        subscriptionType: scenario === "free" ? null : scenario === "agency" ? "AGENCY" : "PROFESSIONAL" } } });
    }
    if (path === "/wp-json/access") {
      assert.equal(route.request().headers()["x-wp-nonce"], "test-nonce");
      if (route.request().method() === "POST") { adminWrites.push(route.request().postDataJSON()); }
      const saved = adminWrites.at(-1) ?? settings;
      return route.fulfill({ json: { settings: saved, status: { mode: "PROTECTED_REQUIRED", provider_configured: true, access_ready: Boolean(saved.oauth_resource_uri) },
        invariants: { relay_scope_without_direct_resource: true } } });
    }
    if (path === "/jsx.js") return route.fulfill({ contentType: "text/javascript; charset=utf-8", body: jsx.outputFiles[0].text });
    if (vendors[path] || /^\/(?:admin|\d+)\.js$/.test(path)) {
      return route.fulfill({ contentType: path.endsWith(".css") ? "text/css" : "text/javascript; charset=utf-8",
        body: await readFile(vendors[path] ?? resolve(output, path.slice(1))) });
    }
    return route.fulfill({ status: 404 });
  });
  await page.goto("https://fixture.test/wp-admin/admin.php?section=mcp-access#public-mcp-access");
  const button = name => page.getByRole("button", { name, exact: true });
  const tab = name => page.getByRole("tab", { name, exact: true });
  await button("Use shared knowledge audiences").click();
  await expect(page.getByText("Knowledge sources", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: "Read knowledge metadata" })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Retrieve excerpts and citations" })).toBeChecked();
  await page.getByRole("textbox", { name: "Look up a record" }).click();
  await expect(page.getByRole("option", { name: "List only", exact: true })).toBeVisible();
  await page.getByRole("option", { name: "List and run", exact: true }).click();
  await page.getByRole("checkbox", { name: "price", exact: true }).check();
  await tab("Protected · Signed in").click();
  const protectedSwitch = page.getByRole("switch", { name: "Enable Protected MCP" });
  await expect(protectedSwitch).toBeDisabled();
  await expect(protectedSwitch).toHaveCSS("opacity", "0");
  await button("Use shared knowledge audiences").click();
  await expect(page.getByText(/active Commerce subscription/)).toBeVisible();
  await expect(page.getByText("Restrict access to selected Cognito users", { exact: true })).toHaveCount(0);
  await tab("Public · No sign-in").click();
  await expect(page.getByRole("checkbox", { name: "price", exact: true })).toBeChecked();
  const publicSwitch = page.getByRole("switch", { name: "Enable Public MCP" });
  await expect(publicSwitch).toBeEnabled();
  await expect(publicSwitch).toHaveCSS("opacity", "0");
  await publicSwitch.focus();
  await publicSwitch.press("Space");
  await expect(publicSwitch).toBeChecked();
  await button("Save Answers access").click();
  await expect(page.getByText("Answers access saved.", { exact: true })).toBeVisible();
  const writes = await page.evaluate(() => window.calls.filter(c => c.method === "PUT"));
  assert.equal(writes.length, 1);
  assert.equal(writes[0].path, "/kb/external-answers/public");
  assert.deepEqual(writes[0].body.expectedBinding, { workspaceId: "workspace", siteId: "site", profile: "default", environment: "test" });
  assert.equal(writes[0].body.expectedETag, "revision1");
  assert.equal(writes[0].body.policy.knowledgeAccess, "shared");
  assert.equal(writes[0].body.policy.enabled, true);
  assert.equal(writes[0].body.policy.sources, undefined);
  assert.deepEqual(writes[0].body.policy.toolAccess, { "structured-content:lookup": "invoke" });
  assert.ok(writes[0].body.policy.operations.includes("answers.tools.invoke"));
  assert.deepEqual(writes[0].body.policy.structuredFields, { clinic: ["price"] });
  await page.goto("https://fixture.test/wp-admin/admin.php?section=mcp-access&flow=1#public-mcp-access");
  await button("Use shared knowledge audiences").click();
  for (const name of ["Process maps", "Workflows", "Email templates", "Webhooks"]) {
    await expect(page.getByRole("switch", { name, exact: true })).not.toBeChecked();
  }
  const webhooks = page.getByRole("switch", { name: "Webhooks", exact: true });
  await webhooks.focus();
  await webhooks.press("Space");
  await expect(webhooks).toBeChecked();
  await page.getByText("Preview catalog", { exact: true }).click();
  await expect(page.getByText("Webhooks · Inquiry integration", { exact: true })).toBeVisible();
  await button("Save Answers access").click();
  await expect(page.getByText("Answers access saved.", { exact: true })).toBeVisible();
  const categoryWrites = await page.evaluate(() => window.calls.filter(c => c.method === "PUT" || c.method === "flow"));
  assert.deepEqual(categoryWrites[0], { method: "flow", kind: "webhook", workspaceId: "workspace", siteId: "site" });
  assert.deepEqual(categoryWrites[1].body.policy.flowCatalog, { categories: ["webhook"], entries: [
    { kind: "webhook", title: "Inquiry integration", description: "Notifies the team." },
  ] });
  await webhooks.focus();
  await webhooks.press("Space");
  await expect(webhooks).not.toBeChecked();
  await button("Save Answers access").click();
  await expect(page.getByText("Answers access saved.", { exact: true })).toBeVisible();
  const cleared = await page.evaluate(() => window.calls.filter(c => c.method === "PUT").at(-1).body.policy.flowCatalog);
  assert.deepEqual(cleared, { categories: [], entries: [] });
  await tab("Staff · Admin MCP").click();
  const help = page.getByRole("heading", { name: "How Admin MCP permissions work" });
  await expect(help).toBeHidden();
  await button("How Admin MCP permissions work").click();
  await expect(page.getByRole("dialog").locator("#admin-mcp-permissions")).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(help).toBeHidden();
  await page.getByText("Direct WordPress OAuth settings", { exact: true }).click();
  await expect(page.getByLabel("External MCP resource URI")).toHaveValue("");
  await expect(page.getByText(new RegExp("tunnel_fixture"))).toHaveCount(0);
  await page.getByLabel("Cognito group name").fill("Editors");
  await tab("Public · No sign-in").click();
  await tab("Staff · Admin MCP").click();
  await expect(page.getByLabel("Cognito group name")).toHaveValue("Editors");
  await button("Save MCP access").click();
  await expect(page.getByText("MCP access settings saved.", { exact: true })).toBeVisible();
  assert.deepEqual(adminWrites[0].group_roles, { Editors: "publisher" });
  assert.equal(adminWrites[0].oauth_resource_uri, legacyTunnel);
  assert.equal(adminWrites[0].enforce_scopes, true);
  if (!await button("Remove legacy OAuth resource").isVisible()) {
    await page.getByText("Direct WordPress OAuth settings", { exact: true }).click();
  }
  await button("Remove legacy OAuth resource").click();
  await button("Save MCP access").click();
  await expect.poll(() => adminWrites.length).toBe(2);
  assert.equal(adminWrites[1].oauth_resource_uri, "");
  assert.equal(adminWrites[1].enforce_scopes, true);
  const directStatus = page.getByText(/^Direct WordPress OAuth is unavailable/);
  await expect(directStatus).toBeVisible();
  await page.getByText("Direct WordPress OAuth settings", { exact: true }).click();
  await expect(directStatus).toBeHidden();
  await tab("Shared knowledge audiences").click();
  await page.getByRole("textbox", { name: "Default knowledge audience" }).click();
  await page.getByRole("option", { name: /Gold membership/ }).click();
  await button("Save access policy").click();
  await page.getByRole("dialog").getByRole("button", { name: "Save access policy" }).click();
  await expect(page.getByText(/Access policy saved\./)).toBeVisible();
  const audienceWrite = await page.evaluate(() => window.calls.find(call => call.method === "audience"));
  assert.deepEqual(audienceWrite.policy.defaultAudience, { group: "commerce-gold" });
  assert.equal(audienceWrite.expected.deploymentId, "deployment");
  assert.equal(audienceWrite.etag, "revision1");
  await page.goto("https://fixture.test/wp-admin/admin.php?section=mcp-access&empty-mappings=1#knowledge-audiences");
  await expect(page.getByText(/^No subscription groups are configured/)).toBeVisible();
  await page.getByRole("textbox", { name: "Default knowledge audience" }).click();
  await expect(page.getByRole("option", { name: /Gold membership/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await button("Save access policy").click();
  await page.getByRole("dialog").getByRole("button", { name: "Save access policy" }).click();
  await expect(page.getByText(/Access policy saved\./)).toBeVisible();
  const firstPublicPolicy = await page.evaluate(() => window.calls.find(call => call.method === "audience"));
  assert.equal(firstPublicPolicy.policy.defaultAudience, "public");
  assert.deepEqual(firstPublicPolicy.policy.postRules, []);
  assert.deepEqual(firstPublicPolicy.policy.taxonomyRules, []);
  assert.equal(firstPublicPolicy.expected.siteId, "site");
  assert.equal(firstPublicPolicy.etag, null);
  await page.goto("https://fixture.test/wp-admin/admin.php?delegate=1");
  await expect(page.getByLabel("Cognito group name")).toBeVisible();
  await button("How Admin MCP permissions work").click();
  await expect(page.getByRole("dialog").locator("#admin-mcp-permissions")).toBeVisible();
  await expect(page.getByText("WPSuite General Settings", { exact: true })).toHaveCount(0);
  assert.equal(await page.getByRole("tab").count(), 0);
  assert.deepEqual(await page.evaluate(() => window.calls), []);
  await page.goto("https://fixture.test/wp-admin/admin.php?section=mcp-access&plugins=answers-only");
  await expect(tab("Public · No sign-in")).toHaveAttribute("aria-selected", "true");
  await expect(button("Use shared knowledge audiences")).toBeVisible();
  await tab("Protected · Signed in").click();
  await button("Use shared knowledge audiences").click();
  await expect(page.getByText(/active Commerce subscription/)).toBeVisible();
  await page.getByRole("tab", { name: /Shared knowledge audiences/ }).click();
  await expect(page.getByText(/Activate Commerce to manage subscription rules/)).toBeVisible();
  await page.getByRole("tab", { name: /Staff · Admin MCP/ }).click();
  await expect(page.getByRole("link", { name: "Install AI Editing" })).toBeVisible();
  await page.goto("https://fixture.test/wp-admin/admin.php?section=mcp-access&plugins=composer-only#protected-mcp-access");
  await expect(page.getByRole("link", { name: "Manage plugin" })).toBeVisible();
  assert.deepEqual(await page.evaluate(() => window.calls), []);
  await tab("Staff · Admin MCP").click();
  await expect(page.getByLabel("Cognito group name")).toBeVisible();
  for (const [plan, message] of [["free", "Site plan: FREE"], ["timeout", "The site plan could not be verified."], ["agency", "Site plan: AGENCY"]]) {
    await page.goto("https://fixture.test/wp-admin/admin.php?section=mcp-access&previously-on=1&plan=" + plan + "#public-mcp-access");
    await expect(page.getByText(message, { exact: true })).toBeVisible();
    if (plan === "agency") {
      await expect(button("Use shared knowledge audiences")).toBeEnabled();
    } else {
      await expect(button("Save Answers access")).toBeDisabled();
      await button("Turn off this channel").click();
      await expect(page.getByText("Answers access saved.", { exact: true })).toBeVisible();
      const revoked = await page.evaluate(() => window.calls.find(c => c.method === "PUT"));
      assert.equal(revoked.body.policy.enabled, false);
      assert.equal(revoked.body.expectedETag, "revision1");
    }
  }
  assert.deepEqual(errors, []);
  console.log("Hub MCP editors passed: public/protected routing, shared subscription audience, retained drafts, individual tool permissions, structured fields, site and ETag, delegated Admin MCP.");
} catch (error) { console.error((await page.locator("body").innerText()).slice(0, 1200)); throw error; } finally { await browser.close(); }
