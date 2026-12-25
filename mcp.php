<?php
// Small read-only MCP server at /mcp. It answers from index.md and profile.json, and stores nothing.
declare(strict_types=1);

const VERSIONS = ['2025-11-25', '2025-06-18'];

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id');
header('Cache-Control: no-store');

function reply(?array $body, int $status = 200): void
{
    http_response_code($status);
    if ($body !== null) {
        header('Content-Type: application/json');
        echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    }
    exit;
}

function fail($id, int $code, string $message, int $status = 200): void
{
    reply(['jsonrpc' => '2.0', 'id' => $id, 'error' => ['code' => $code, 'message' => $message]], $status);
}

$method = $_SERVER['REQUEST_METHOD'];
if ($method === 'OPTIONS') reply(null, 204);
// /mcp/server-card
if (isset($_GET['card']) && ($method === 'GET' || $method === 'HEAD')) {
    header('Content-Type: application/mcp-server-card+json');
    header('Access-Control-Allow-Methods: GET');
    header('Access-Control-Allow-Headers: Content-Type, If-None-Match');
    header('Cache-Control: public, max-age=3600');
    readfile(__DIR__ . '/.well-known/mcp/server-card.json');
    exit;
}
if ($method !== 'POST') {
    header('Allow: POST, OPTIONS');
    fail(null, -32000, 'This MCP server accepts POST only.', 405);
}

$version = $_SERVER['HTTP_MCP_PROTOCOL_VERSION'] ?? null;
if ($version !== null && !in_array($version, VERSIONS, true)) {
    fail(null, -32600, 'Unsupported protocol version. Supported: ' . implode(', ', VERSIONS), 400);
}

$raw = (string) file_get_contents('php://input', false, null, 0, 65537);
if (strlen($raw) > 65536) fail(null, -32600, 'Request too large.', 413);
$request = json_decode($raw);
if (json_last_error() !== JSON_ERROR_NONE) fail(null, -32700, 'Parse error.', 400);
if (!is_object($request) || ($request->jsonrpc ?? null) !== '2.0') fail(null, -32600, 'Invalid request.', 400);

// Notifications and responses need no answer
if (!isset($request->id) || !isset($request->method)) reply(null, 202);
$id = $request->id;
if ((!is_int($id) && !is_string($id)) || !is_string($request->method)) fail(null, -32600, 'Invalid request.', 400);

$tools = [
    'get_profile' => ['Get profile', 'Full profile of Arif Mammadov as Markdown: work, experience, education and skills.'],
    'list_projects' => ['List projects', 'Products and client websites Arif Mammadov has built, as JSON.'],
    'get_contact' => ['Get contact details', 'How to reach Arif Mammadov: email, LinkedIn, location and resume link, as JSON.'],
];

$params = $request->params ?? null;
$result = null;
switch ($request->method) {
    case 'initialize':
        $asked = $params->protocolVersion ?? null;
        $result = [
            'protocolVersion' => in_array($asked, VERSIONS, true) ? $asked : VERSIONS[0],
            'capabilities' => ['tools' => new stdClass()],
            'serverInfo' => ['name' => 'com.arifmammadov/profile', 'title' => 'Arif Mammadov', 'version' => '1.0.0'],
        ];
        break;
    case 'ping':
        $result = new stdClass();
        break;
    case 'tools/list':
        $list = [];
        foreach ($tools as $name => [$title, $description]) {
            $list[] = [
                'name' => $name,
                'title' => $title,
                'description' => $description,
                'inputSchema' => ['type' => 'object', 'properties' => new stdClass(), 'additionalProperties' => false],
                'annotations' => ['readOnlyHint' => true, 'openWorldHint' => false],
            ];
        }
        $result = ['tools' => $list];
        break;
    case 'tools/call':
        $name = $params->name ?? null;
        if (!is_string($name) || !isset($tools[$name])) fail($id, -32602, 'Unknown tool.');
        if ($name === 'get_profile') {
            $text = file_get_contents(__DIR__ . '/index.md');
        } else {
            $profile = json_decode((string) file_get_contents(__DIR__ . '/profile.json'));
            $text = json_encode($name === 'list_projects' ? $profile->projects : $profile->contact, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        }
        $result = ['content' => [['type' => 'text', 'text' => $text]], 'isError' => false];
        break;
    default:
        fail($id, -32601, 'Method not found.');
}
reply(['jsonrpc' => '2.0', 'id' => $id, 'result' => $result]);
