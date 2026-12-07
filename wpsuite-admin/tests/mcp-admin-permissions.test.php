<?php

use SmartCloud\WPSuite\Hub\McpAdminPermissions;

require dirname(__DIR__) . '/php/mcp-admin-permissions.php';

function expectSame($expected, $actual, string $message): void
{
    if ($expected !== $actual) {
        throw new RuntimeException($message);
    }
}

$profiles = array(
    'price-editor' => array('permissions' => array('content.read', 'content.propose')),
    'theme-approver' => array('permissions' => array('theme.apply')),
);
$scopes = array('composer.read', 'composer.propose', 'composer.site.build');
$roles = McpAdminPermissions::ROLES;
foreach (array_slice($roles, 1) as $index => $role) {
    expectSame(array(), array_diff(McpAdminPermissions::role_permissions($roles[$index]), McpAdminPermissions::role_permissions($role)), 'Higher roles must retain lower role operations.');
}
expectSame(false, in_array('theme.apply', McpAdminPermissions::role_permissions('site-builder'), true), 'Theme approval must be explicit.');
expectSame(null, McpAdminPermissions::operation_grants(array('publisher'), $profiles, 'reader', $scopes), 'Built-in roles use the role evaluator.');
expectSame(array('content.read'), McpAdminPermissions::operation_grants(array('price-editor', 'theme-approver'), $profiles, 'reader', $scopes), 'The client ceiling intersects the combined group grants.');
expectSame(array(), McpAdminPermissions::operation_grants(array('theme-approver'), $profiles, null, array('composer.read')), 'A custom permission needs its own OAuth scope.');
expectSame(array('theme.apply'), McpAdminPermissions::operation_grants(array('theme-approver'), $profiles, null, $scopes), 'An explicit theme permission survives the matching scope.');
expectSame(array(), McpAdminPermissions::operation_grants(array('reader'), $profiles, 'theme-approver', $scopes), 'A custom client ceiling cannot grant an unassigned operation.');
expectSame('composer.read', McpAdminPermissions::canonical_scope('https://site.test/mcp/read', 'https://site.test/mcp', false), 'A scope bound to this resource must resolve.');
expectSame(null, McpAdminPermissions::canonical_scope('https://other.test/mcp/read', 'https://site.test/mcp', false), 'A different resource cannot supply an admin scope.');
expectSame(null, McpAdminPermissions::canonical_scope('composer/read', '', false), 'A legacy scope alias requires opt-in.');
echo "Hub MCP admin permissions passed.\n";
