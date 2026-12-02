import { ancestors, isServer, msg, norm } from "./util.js";

const SQL =
  /^\s*(--[^\n]*\n\s*)*(SELECT|INSERT|UPDATE|DELETE|WITH|REPLACE)\b|\b(FROM|INTO|SET|WHERE|JOIN)\b[\s\S]*\b(SELECT|WHERE|VALUES|ORDER BY|LIMIT)\b|\bSELECT\b[\s\S]+\bFROM\b/i;
const sqlText = (node) =>
  node.type === "Literal" ? String(node.value) : node.quasis.map((q, i) => q.value.cooked + (i < node.expressions.length ? "${}" : "")).join("");
const looksSql = (s) => SQL.test(s) && /\b(FROM|INTO|UPDATE|SET)\b/i.test(s);

function sqlNodes(visit) {
  return {
    Literal(node) {
      if (typeof node.value === "string" && looksSql(node.value)) visit(node, node.value);
    },
    TemplateLiteral(node) {
      if (node.parent && node.parent.type === "TaggedTemplateExpression") return;
      const s = sqlText(node);
      if (looksSql(s)) visit(node, s);
    },
  };
}

/** optimizing-queries Q7: select the columns you need. */
export const noSelectStar = {
  meta: { type: "problem", docs: { description: "No SELECT *" } },
  create(context) {
    if (!isServer(context.filename)) return {};
    return sqlNodes((node, s) => {
      if (/\bSELECT\s+(DISTINCT\s+)?(\w+\.)?\*/i.test(s))
        context.report({
          node,
          message: msg(
            "SELECT * in a query.",
            "Wide rows cost response size and JSON work, and the shape drifts when a column is added.",
            "list the columns; post lists use POST_SELECT via posts() in src/server/db.ts.",
            "optimizing-queries",
            "Q7",
          ),
        });
    });
  },
};

/** docs/ARCHITECTURE.md conventions: always bind values, never interpolate them into SQL. */
export const noSqlInterpolation = {
  meta: { type: "problem", docs: { description: "No interpolated/concatenated SQL" } },
  create(context) {
    if (!isServer(context.filename)) return {};
    const safe = (e, prevQuasi) => {
      if (/\?\s*$/.test(prevQuasi)) return true; // ?${n}: a numbered bind parameter
      if (e.type === "Identifier" && /^[A-Z][A-Z0-9_]*$/.test(e.name)) return true; // module SQL fragment
      if (e.type === "CallExpression" && e.callee.type === "Identifier" && /^[A-Z][A-Z0-9_]*$/.test(e.callee.name)) return true; // FRIEND_IDS(1)
      if (e.type === "MemberExpression" && e.object.type === "Identifier" && /^[A-Z][A-Z0-9_]*$/.test(e.object.name)) return true;
      // xs.map(() => "?").join(",") / xs.map((_, i) => `?${i + 2}`).join(","): placeholder lists
      if (e.type === "CallExpression" && e.callee.type === "MemberExpression" && e.callee.property.name === "join") {
        const m = e.callee.object;
        if (m.type === "CallExpression" && m.callee.type === "MemberExpression" && m.callee.property.name === "map") {
          const fn = m.arguments[0];
          const body = fn && fn.body;
          if (body && body.type === "Literal" && /^\?\d*$/.test(String(body.value))) return true;
          if (body && body.type === "TemplateLiteral" && body.quasis.every((q) => /^\??$/.test(q.value.cooked))) return true;
        }
      }
      return false;
    };
    const report = (node) =>
      context.report({
        node,
        message: msg(
          "A value is interpolated or concatenated into SQL.",
          "Interpolated values are an injection risk and defeat D1's statement cache.",
          'bind it: prepare("... WHERE id = ?").bind(id). Module SQL fragments (UPPER_CASE consts) and placeholder lists (xs.map(() => "?").join(",")) are fine; anything else needs a disable with the reason it is safe.',
          "agents",
          "security basics, SQL is bound",
        ),
      });
    return {
      TemplateLiteral(node) {
        if (!looksSql(sqlText(node))) return;
        node.expressions.forEach((e, i) => {
          if (!safe(e, node.quasis[i].value.cooked)) report(e);
        });
      },
      BinaryExpression(node) {
        if (node.operator !== "+") return;
        const side = (n) =>
          (n.type === "Literal" && typeof n.value === "string" && looksSql(n.value)) || (n.type === "TemplateLiteral" && looksSql(sqlText(n)));
        if ((side(node.left) || side(node.right)) && !(node.parent && node.parent.type === "BinaryExpression" && node.parent.operator === "+")) report(node);
      },
    };
  },
};

const QUERY_METHODS = /^(first|all|run|raw)$/;
/** optimizing-queries Q15/Q14: no awaited query per loop iteration. */
export const noQueryInLoop = {
  meta: { type: "problem", docs: { description: "No N+1 queries in loops" } },
  create(context) {
    if (!isServer(context.filename)) return {};
    return {
      AwaitExpression(node) {
        const a = node.argument;
        if (!(a && a.type === "CallExpression" && a.callee.type === "MemberExpression" && QUERY_METHODS.test(a.callee.property.name))) return;
        let chain = a.callee.object;
        let isDb = false;
        while (chain && chain.type === "CallExpression") {
          if (chain.callee.type === "MemberExpression" && chain.callee.property.name === "prepare") isDb = true;
          chain = chain.callee.type === "MemberExpression" ? chain.callee.object : null;
        }
        if (!isDb) return;
        for (const p of ancestors(node)) {
          if (/^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/.test(p.type)) return;
          if (/^(ForStatement|ForOfStatement|ForInStatement|WhileStatement|DoWhileStatement)$/.test(p.type)) {
            context.report({
              node,
              message: msg(
                "A D1 query is awaited inside a loop (N+1).",
                "Each iteration is a round trip and its own rows-read bill.",
                "fetch the set once with IN (...)/json_each(?) or a join; batch writes with db.batch([...]).",
                "optimizing-queries",
                "Q15 / Q14",
              ),
            });
            return;
          }
        }
      },
    };
  },
};

/** optimizing-queries Q9: never COUNT(*) a whole growing table on a request path. */
export const noUnboundedCount = {
  meta: { type: "problem", docs: { description: "No whole-table COUNT(*)" } },
  create(context) {
    if (!isServer(context.filename)) return {};
    return sqlNodes((node, s) => {
      const m = s.match(/\bCOUNT\(\s*\*\s*\)[\s\S]*?\bFROM\s+("?\w+"?)/i);
      if (m && !/\bWHERE\b/i.test(s.slice(m.index)))
        context.report({
          node,
          message: msg(
            `COUNT(*) over the whole ${m[1]} table.`,
            "A full count reads every row, every request.",
            "read a counter row (the counter table, migrations/0002_app.sql) or count a small indexed scope (WHERE user_id = ?).",
            "optimizing-queries",
            "Q9",
          ),
        });
    });
  },
};

/** optimizing-queries Q11: keyset pagination over OFFSET. */
export const noOffsetPagination = {
  meta: { type: "problem", docs: { description: "Keyset over OFFSET" } },
  create(context) {
    if (!isServer(context.filename)) return {};
    return sqlNodes((node, s) => {
      if (/\bOFFSET\b/i.test(s))
        context.report({
          node,
          message: msg(
            "OFFSET pagination.",
            "OFFSET reads and throws away every skipped row, so deep pages cost the whole prefix.",
            "use keyset: WHERE (published_at, id) < (?, ?) ORDER BY published_at DESC, id DESC LIMIT n. OFFSET is fine only over a small partial-indexed set (sitemaps): disable with that reason.",
            "optimizing-queries",
            "Q11",
          ),
        });
    });
  },
};

/** optimizing-queries Q7 + AGENTS: post lists go through posts(); no unbound exec(). */
export const d1ViaHelpers = {
  meta: { type: "problem", docs: { description: "Post lists via posts(); no DB.exec" } },
  create(context) {
    const f = norm(context.filename);
    if (!isServer(f)) return {};
    const isDbFile = /src\/server\/db\.ts$/.test(f);
    return {
      CallExpression(node) {
        const c = node.callee;
        if (c.type !== "MemberExpression" || c.computed) return;
        if (
          c.property.name === "exec" &&
          /DB$|^db$/.test(c.object.type === "Identifier" ? c.object.name : c.object.type === "MemberExpression" ? c.object.property.name : "")
        )
          context.report({
            node,
            message: msg(
              "DB.exec() runs unbound SQL.",
              "exec() cannot bind values and runs every statement in one unmetered string.",
              "use prepare(sql).bind(...) or db.batch([...]).",
              "optimizing-queries",
              "Q14 / AGENTS conventions",
            ),
          });
        if (c.property.name === "prepare" && !isDbFile) {
          const a = node.arguments[0];
          if (
            a &&
            a.type === "TemplateLiteral" &&
            a.expressions.some((e) => e.type === "Identifier" && (e.name === "POST_SELECT" || e.name === "COLLECTION_SELECT"))
          )
            context.report({
              node,
              message: msg(
                "POST_SELECT prepared by hand.",
                "Every post list must share one card shape and the toCard() mapping.",
                "call posts(db, userId, tail, ...params) from src/server/db.ts.",
                "optimizing-queries",
                "Q7",
              ),
            });
        }
      },
    };
  },
};

/** AGENTS.md: server code runs on workerd; no Bun.* in src/. */
export const noBunInSrc = {
  meta: { type: "problem", docs: { description: "No Bun APIs in src/" } },
  create(context) {
    if (!/(^|\/)src\//.test(norm(context.filename))) return {};
    return {
      MemberExpression(node) {
        if (node.object.type === "Identifier" && node.object.name === "Bun")
          context.report({
            node,
            message: msg(
              "Bun.* used in src/.",
              "The app runs on Cloudflare workerd, where Bun does not exist.",
              "use Web/Workers APIs (fetch, crypto.subtle, Response, ...); Bun is for scripts/, seed/ and test/ only.",
              "agents",
              "stack, Bun runs the tooling",
            ),
          });
      },
    };
  },
};
