"""Write schema/session.schema.json. The web app generates its TypeScript types from it."""
import json
import pathlib

from .models import Contract

out = pathlib.Path(__file__).resolve().parents[2] / "schema" / "session.schema.json"
out.parent.mkdir(exist_ok=True)


def strip(node, top=True):
    """Drop per-property titles so generated TypeScript uses plain field types."""
    if isinstance(node, dict):
        return {k: strip(v, False) for k, v in node.items() if not (k == "title" and isinstance(v, str) and not top)}
    if isinstance(node, list):
        return [strip(v, False) for v in node]
    return node


schema = Contract.model_json_schema()
schema["$defs"] = {k: {**strip(v), "title": k} for k, v in schema["$defs"].items()}
schema = {**strip(schema), "title": "Contract"}
out.write_text(json.dumps(schema, indent=2))
print("wrote", out)
