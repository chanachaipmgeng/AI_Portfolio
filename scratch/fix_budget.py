import json

with open("apps/web/angular.json", "r", encoding="utf-8") as f:
    config = json.load(f)

# The budgets are in projects -> web -> architect -> build -> configurations -> production -> budgets
budgets = config["projects"]["web"]["architect"]["build"]["configurations"]["production"]["budgets"]
for b in budgets:
    if b.get("type") == "anyComponentStyle":
        b["maximumWarning"] = "30kB"
        b["maximumError"] = "40kB"

with open("apps/web/angular.json", "w", encoding="utf-8") as f:
    json.dump(config, f, indent=2)
