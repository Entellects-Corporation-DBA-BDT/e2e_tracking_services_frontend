<?php
require __DIR__ . "/config.php";
$file = tempnam(sys_get_temp_dir(), "ja_env_");
try {
    putenv("JOB_AGENT_URL");
    putenv("JOB_AGENT_TOKEN");
    file_put_contents(
        $file,
        "JOB_AGENT_URL=http://127.0.0.1:8787\nJOB_AGENT_TOKEN=synthetic-gateway-token\nOPENAI_API_KEY=synthetic-provider-key\n",
    );
    $settings = jobAgentSettings($file);
    if (
        $settings !== [
            "JOB_AGENT_URL" => "http://127.0.0.1:8787",
            "JOB_AGENT_TOKEN" => "synthetic-gateway-token",
        ]
    ) {
        throw new Exception("Private gateway settings were not isolated.");
    }
    putenv("JOB_AGENT_URL=https://worker.example.test");
    if (jobAgentSettings($file)["JOB_AGENT_URL"] !== "https://worker.example.test") {
        throw new Exception("Environment override failed.");
    }
    echo "Gateway .env loading and provider-key isolation passed.\n";
} finally {
    unlink($file);
    putenv("JOB_AGENT_URL");
    putenv("JOB_AGENT_TOKEN");
}
