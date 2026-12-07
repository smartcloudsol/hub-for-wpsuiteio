import { useEffect, useRef } from "react";
import { Drawer, Stack, Text, Title, List, Code } from "@mantine/core";

import classes from "./main.module.css";
import { AdminAccessHelp } from "./mcp-access/AdminAccessHelp";
import "./doc-sidebar.css";

interface DocSidebarProps {
  opened: boolean;
  close: () => void;
  scrollToId: string;
  adminMcpOnly?: boolean;
}

export function DocSidebar({ opened, close, scrollToId, adminMcpOnly = false }: DocSidebarProps) {
  const highlightTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const scrollHighlightTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    // Clear any pending scroll/highlight operations from previous renders/opens
    if (scrollHighlightTimeoutRef.current) {
      clearTimeout(scrollHighlightTimeoutRef.current);
      scrollHighlightTimeoutRef.current = null;
    }
    // Clear any lingering highlight timeouts
    if (highlightTimeoutRef.current) {
      clearTimeout(highlightTimeoutRef.current);
      highlightTimeoutRef.current = null;
    }
    // Always remove existing highlights immediately when the effect re-runs or drawer closes
    document
      .querySelectorAll(`.${classes["highlighted-doc-item"]}`)
      .forEach((el) => el.classList.remove(classes["highlighted-doc-item"]));

    // Only proceed if the drawer is currently open and has an ID to scroll to
    if (!opened || !scrollToId) {
      return;
    }

    // Schedule the DOM manipulation to run after the current render cycle
    scrollHighlightTimeoutRef.current = setTimeout(() => {
      const targetElement = document.getElementById(scrollToId);

      if (!targetElement) {
        scrollHighlightTimeoutRef.current = null;
        return;
      }

      // Scroll to the element
      targetElement.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });

      // Highlight the element
      targetElement.classList.add(classes["highlighted-doc-item"]);

      // Remove the highlight after a short duration
      highlightTimeoutRef.current = setTimeout(() => {
        targetElement.classList.remove(classes["highlighted-doc-item"]);
        highlightTimeoutRef.current = null;
      }, 2000); // Highlight for 2 seconds

      scrollHighlightTimeoutRef.current = null; // Clear the ref once done
    }, 0); // Delay of 0ms pushes execution after the current event loop cycle

    // Cleanup function for the useEffect
    return () => {
      // Clear the main scroll/highlight timeout if the component unmounts or dependencies change
      if (scrollHighlightTimeoutRef.current) {
        clearTimeout(scrollHighlightTimeoutRef.current);
        scrollHighlightTimeoutRef.current = null;
      }
      // Clear the highlight removal timeout if the component unmounts or dependencies change
      if (highlightTimeoutRef.current) {
        clearTimeout(highlightTimeoutRef.current);
        highlightTimeoutRef.current = null;
      }
      // Ensure highlights are removed on cleanup as well
      document
        .querySelectorAll(`.${classes["highlighted-doc-item"]}`)
        .forEach((el) => el.classList.remove(classes["highlighted-doc-item"]));
    };
  }, [opened, scrollToId]);

  return (
    <Drawer
      classNames={{ content: "wpsuite-doc-sidebar" }}
      opened={opened}
      onClose={close}
      position="right"
      title="Documentation"
      zIndex={999999}
    >
      <Stack gap="md">
        {!adminMcpOnly && <>
        <Title order={2}>WPSuite General Settings</Title>
        <Text>
          These settings apply site-wide to all WPSuite.io plugins. Configure
          them once here instead of in each individual plugin.
        </Text>

        <Title order={3} mt="md" id="wpsuite-theme-css">
          Custom WPSuite CSS
        </Title>
        <Text>
          WPSuite blocks render their important frontend UI inside shadow roots,
          so regular WordPress Additional CSS does not automatically reach their
          internal buttons and component chrome.
        </Text>
        <Text>
          Use this field for <strong>site-wide shared styling</strong> across
          WPSuite plugins, especially for common button, spacing, and surface
          rules. Keep using per-block <Code>themeOverrides</Code> when a single
          block instance needs a custom theme.
        </Text>
        <Text>
          The button opens WordPress&apos;s built-in CSS editor. WordPress stores
          and validates the stylesheet under the dedicated{" "}
          <Code>smartcloud-wpsuiteio-theme</Code> key, while WP Suite exposes
          the published value through a virtual <Code>theme.css</Code> URL for
          its components.
        </Text>
        <Text>
          Add one absolute HTTP(S) or site-relative stylesheet URL per line in
          Additional stylesheet URLs. Relative paths resolve from the current
          WordPress site root, including its multisite subdirectory. These
          stylesheets load after the shared Theme CSS in supported frontend
          shadow roots. External stylesheets must be trusted and accessible to
          visitors; their contents are not validated by the WordPress CSS editor.
        </Text>
        <List size="sm" spacing="sm" mt="xs">
          <List.Item>
            Prefer stable component selectors that WPSuite controls, such as
            Amplify button classes, over theme-level page selectors.
          </List.Item>
          <List.Item>
            Keep this file focused on shared design tokens and reusable visual
            rules, not one-off page tweaks.
          </List.Item>
          <List.Item>
            Publishing an empty stylesheet makes the virtual CSS URL inactive.
          </List.Item>
        </List>

        <Title order={3} mt="md" id="custom-translations">
          Custom translations
        </Title>
        <Text>
          The catalog editor stores one shared set of label overrides for all
          WP Suite plugins on this site. Rows are original source strings and
          columns are locales. A missing cell uses the plugin&apos;s built-in
          translation or source text; an explicitly empty cell intentionally
          renders an empty label.
        </Text>
        <Text>
          Choose the default locale used after any component-specific fallback
          and before English. Its column stays first in the editor, and new
          source keys are initialized in that column.
        </Text>
        <Text>
          Search source keys and translated values, narrow missing entries to a
          locale, sort by any column, and choose how many rows appear per page.
        </Text>
        <Text>
          Cell edits stay in the browser until you choose "Save all changes".
          Enter applies a cell edit to the draft, Shift+Enter inserts a line,
          and Escape cancels the active edit. Discard changes restores the last
          saved catalog.
        </Text>
        <Text>
          JSON imports are validated in full before the draft changes. Use
          Initialize for an empty catalog, or merge while either keeping or
          overwriting conflicting saved values. The saved JSON download is the
          same public catalog consumed by WP Suite components.
        </Text>

        {/* ── reCAPTCHA Site Key ──────────────────────────────────── */}
        <Title order={3} mt="md" id="recaptcha-site-key">
          Google reCAPTCHA (v3) Site Key
        </Title>
        <Text>
          Google reCAPTCHA protects your site from automated abuse without
          annoying your real visitors. Gatey and other WPSuite plugins can work
          with both the standard and Enterprise APIs.
        </Text>
        <Text>
          Simply paste your Site Key here. This key is required for components
          that use <Code>grecaptcha.execute()</Code> (mandatory for Enterprise).
          The matching Secret Key is only required server-side when you verify
          tokens in a custom API (for example, in a pre-sign-up Lambda
          function).
        </Text>
        <List size="sm" spacing="sm" mt="xs">
          <List.Item>
            <strong>Standard reCAPTCHA v3:</strong> Create your site key at{" "}
            <a
              href="https://www.google.com/recaptcha/admin"
              target="_blank"
              rel="noopener noreferrer"
            >
              https://www.google.com/recaptcha/admin
            </a>
            . Select "reCAPTCHA v3" and add your domain.
          </List.Item>
          <List.Item>
            <strong>reCAPTCHA Enterprise:</strong> Set up your key at{" "}
            <a
              href="https://cloud.google.com/recaptcha-enterprise/docs/create-key"
              target="_blank"
              rel="noopener noreferrer"
            >
              Google Cloud Console
            </a>
            , then check the "Use reCAPTCHA Enterprise" box below.
          </List.Item>
        </List>

        {/* ── Use reCAPTCHA Enterprise ────────────────────────────── */}
        <Title order={3} mt="md" id="use-recaptcha-enterprise">
          Use reCAPTCHA Enterprise
        </Title>
        <Text>
          Enable this if you're using{" "}
          <strong>Google reCAPTCHA Enterprise</strong> instead of the standard
          version. Components need this setting even if provider rendering is
          disabled.
        </Text>
        <Text>
          reCAPTCHA Enterprise provides additional features like fraud
          prevention, advanced analytics, and SLA-backed support. It requires a
          Google Cloud project and may incur costs based on usage.
        </Text>
        <Text>
          When enabled and provider rendering is active, WPSuite will load the
          Enterprise API endpoint (
          <Code>www.google.com/recaptcha/enterprise.js</Code> or{" "}
          <Code>recaptcha.net/recaptcha/enterprise.js</Code> if you also enable
          "Use recaptcha.net").
        </Text>

        {/* ── Render reCAPTCHA Provider ───────────────────────────── */}
        <Title order={3} mt="md" id="render-recaptcha-provider">
          Render reCAPTCHA Provider
        </Title>
        <Text>
          When enabled (default), WPSuite plugins will automatically inject the
          Google reCAPTCHA script into your pages where needed. This is the
          recommended setting for most sites.
        </Text>
        <Text>
          <strong>When to disable:</strong> If you already have a site-wide
          reCAPTCHA script loaded (for example, through a theme or another
          plugin), disable this option to prevent loading the script twice.
        </Text>
        <Text>
          Note: When disabled, the <Code>Use recaptcha.net</Code> setting below
          will also be disabled, since it only applies to the WPSuite provider.
          However, <Code>Use reCAPTCHA Enterprise</Code> remains enabled because
          components need this information even when the provider is not
          rendered.
        </Text>

        {/* ── Use recaptcha.net ────────────────────────────────────── */}
        <Title order={3} mt="md" id="use-recaptcha-net">
          Use recaptcha.net
        </Title>
        <Text>
          By default, reCAPTCHA loads from <Code>www.google.com</Code>. If you
          enable this option, it will load from <Code>recaptcha.net</Code>{" "}
          instead.
        </Text>
        <Text>
          <strong>When to use this:</strong> Some regions or networks block
          Google services. The <Code>recaptcha.net</Code> domain is often
          accessible in these regions and provides the same functionality.
        </Text>
        <Text>
          This setting only applies when "Render reCAPTCHA Provider" is enabled.
          The URLs used will be:
        </Text>
        <List size="sm" mt="xs">
          <List.Item>
            Standard: <Code>recaptcha.net/recaptcha/api.js</Code>
          </List.Item>
          <List.Item>
            Enterprise: <Code>recaptcha.net/recaptcha/enterprise.js</Code>
          </List.Item>
        </List>

        <Text mt="lg" size="sm" c="dimmed" fs="italic">
          For more information about implementing reCAPTCHA in your custom
          authentication flows, see the{" "}
          <a
            href="https://wpsuite.io/docs/gatey"
            target="_blank"
            rel="noopener noreferrer"
          >
            Gatey documentation
          </a>
          .
        </Text>
        </>}
        <AdminAccessHelp />
      </Stack>
    </Drawer>
  );
}
