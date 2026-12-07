<?php
// Read-only database metadata audit. Never emits credentials, account rows, hashes or personal data.
if (PHP_SAPI !== "cli") {
    exit(2);
}
set_exception_handler(function ($e) {
    fwrite(
        STDERR,
        json_encode([
            "success" => false,
            "message" => "Read-only database audit failed; inspect local configuration privately.",
        ]) . PHP_EOL,
    );
    exit(1);
});
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
require "C:/xampp/htdocs/E2E_Tracking/config/db.php";
$conn->set_charset("utf8mb4");
$conn->query("START TRANSACTION READ ONLY");
function rows($sql)
{
    global $conn;
    return $conn->query($sql)->fetch_all(MYSQLI_ASSOC);
}
$db = $conn->real_escape_string($conn->query("SELECT DATABASE() AS n")->fetch_assoc()["n"]);
$result = [
    "checked_at" => gmdate("c"),
    "server" => rows(
        "SELECT VERSION() AS version,@@sql_mode AS sql_mode,@@character_set_database AS charset,@@collation_database AS collation",
    )[0],
    "tables" => [],
    "checks" => [],
];
foreach (
    rows(
        "SELECT TABLE_NAME,ENGINE,TABLE_ROWS,TABLE_COLLATION FROM information_schema.TABLES WHERE TABLE_SCHEMA='$db' AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME",
    )
    as $table
) {
    $name = $table["TABLE_NAME"];
    $safe = str_replace("`", "``", $name);
    $quoted = $conn->real_escape_string($name);
    $table["columns"] = rows(
        "SELECT COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLUMN_KEY,EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='$db' AND TABLE_NAME='$quoted' ORDER BY ORDINAL_POSITION",
    );
    $table["indexes"] = rows(
        "SELECT INDEX_NAME,NON_UNIQUE,SEQ_IN_INDEX,COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA='$db' AND TABLE_NAME='$quoted' ORDER BY INDEX_NAME,SEQ_IN_INDEX",
    );
    $table["foreign_keys"] = rows(
        "SELECT COLUMN_NAME,REFERENCED_TABLE_NAME,REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA='$db' AND TABLE_NAME='$quoted' AND REFERENCED_TABLE_NAME IS NOT NULL",
    );
    $result["tables"][$name] = $table;
}
$relationships = [
    ["users", "position_id", "positions", "id"],
    ["users", "employee_id", "employees", "id"],
    ["permissions", "position_id", "positions", "id"],
    ["permissions", "resource_id", "resources", "id"],
    ["user_permissions", "user_id", "users", "id"],
    ["user_permissions", "resource_id", "resources", "id"],
    ["teamflow_candidates", "user_id", "users", "id"],
    ["teamflow_employee_work_status", "candidate_id", "teamflow_candidates", "id"],
    ["teamflow_employee_work_status", "user_id", "users", "id"],
    ["teamflow_projects", "lead_user_id", "users", "id"],
    ["teamflow_issues", "assignee_user_id", "users", "id"],
];
foreach ($relationships as [$table, $column, $parent, $key]) {
    if (
        !isset($result["tables"][$table], $result["tables"][$parent]) ||
        !in_array($column, array_column($result["tables"][$table]["columns"], "COLUMN_NAME"))
    ) {
        continue;
    }
    $count = (int) $conn
        ->query(
            "SELECT COUNT(*) AS n FROM `$table` c LEFT JOIN `$parent` p ON p.`$key`=c.`$column` WHERE c.`$column` IS NOT NULL AND c.`$column`>0 AND p.`$key` IS NULL",
        )
        ->fetch_assoc()["n"];
    $result["checks"][] = ["name" => "$table.$column -> $parent.$key", "orphan_count" => $count];
}
if (isset($result["tables"]["users"])) {
    $result["checks"][] = [
        "name" => "Duplicate normalized user emails",
        "count" => (int) $conn
            ->query(
                "SELECT COUNT(*) n FROM (SELECT LOWER(TRIM(email)) e FROM users WHERE email IS NOT NULL AND TRIM(email)<>'' GROUP BY LOWER(TRIM(email)) HAVING COUNT(*)>1) d",
            )
            ->fetch_assoc()["n"],
    ];
    $result["checks"][] = [
        "name" => "Users with empty password storage",
        "count" => (int) $conn
            ->query("SELECT COUNT(*) n FROM users WHERE password IS NULL OR password=''")
            ->fetch_assoc()["n"],
    ];
}
$result["routines"] = rows(
    "SELECT ROUTINE_NAME,ROUTINE_TYPE FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA='$db'",
);
$result["triggers"] = rows(
    "SELECT TRIGGER_NAME,EVENT_MANIPULATION,EVENT_OBJECT_TABLE,ACTION_TIMING FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA='$db'",
);
$conn->rollback();
echo json_encode($result, JSON_PRETTY_PRINT | JSON_INVALID_UTF8_SUBSTITUTE);
$conn->close();
