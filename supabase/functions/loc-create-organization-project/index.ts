// Setup Supabase Edge Runtime
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

Deno.serve(async (req)=>{
  try {
    if (req.method !== "POST") {
      return new Response(JSON.stringify({
        error: "Only POST allowed"
      }), {
        status: 405,
        headers: {
          "Content-Type": "application/json"
        }
      });
    }

    const { organization_id, name, region } = await req.json();
    if (!organization_id || !name || !region) {
      return new Response(JSON.stringify({
        error: "Missing organization_id, name or region"
      }), {
        status: 400,
        headers: {
          "Content-Type": "application/json"
        }
      });
    }

    const managementApiKey = Deno.env.get("MANAGEMENT_API_KEY");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!managementApiKey || !supabaseUrl || !serviceRoleKey) {
      return new Response(JSON.stringify({
        error: "Missing required environment variables"
      }), {
        status: 500,
        headers: {
          "Content-Type": "application/json"
        }
      });
    }
    
    const controlDb = createClient(supabaseUrl, serviceRoleKey);
    const { data: org, error: orgError } = await controlDb.from("organizations").select("id, supabase_org_id, name, status").eq("id", organization_id).single();
    if (orgError || !org) {
      return new Response(JSON.stringify({
        error: "Organization not found in control DB"
      }), {
        status: 404,
        headers: {
          "Content-Type": "application/json"
        }
      });
    }
    const dbPass = crypto.randomUUID().replace(/-/g, "");
    const projectRes = await fetch("https://api.supabase.com/v1/projects", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${managementApiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        name,
        db_pass: dbPass,
        organization_id: org.supabase_org_id,
        region
      })
    });
    if (!projectRes.ok) {
      const err = await projectRes.text();
      return new Response(JSON.stringify({
        error: "Failed to create topaz",
        details: err
      }), {
        status: 400,
        headers: {
          "Content-Type": "application/json"
        }
      });
    }
    const project = await projectRes.json();
    const keysRes = await fetch(`https://api.supabase.com/v1/projects/${project.id}/api-keys`, {
      headers: {
        Authorization: `Bearer ${managementApiKey}`,
        "Content-Type": "application/json"
      }
    });
    if (!keysRes.ok) {
      const err = await keysRes.text();
      return new Response(JSON.stringify({
        error: "Failed to fetch API keys",
        details: err
      }), {
        status: 500,
        headers: {
          "Content-Type": "application/json"
        }
      });
    }
    const keys = await keysRes.json();
    const anonKey = keys.find((k)=>k.name === "anon")?.api_key ?? null;
    const serviceKey = keys.find((k)=>k.name === "service_role")?.api_key ?? null;
    const { error: insertError } = await controlDb.from("organization_projects").insert({
      organization_id: org.id,
      name,
      supabase_project_id: project.id,
      supabase_ref: project.ref,
      db_password: dbPass,
      anon_key: anonKey,
      service_key: serviceKey,
      status: "active",
      created_at: new Date().toISOString()
    });
    if (insertError) {
      return new Response(JSON.stringify({
        error: "Failed to save project in control DB",
        details: insertError
      }), {
        status: 500,
        headers: {
          "Content-Type": "application/json"
        }
      });
    }
    return new Response(JSON.stringify({
      success: true,
      message: "Topaz created successfully",
      project,
      apiKeys: {
        anon: anonKey,
        service: serviceKey
      }
    }), {
      status: 201,
      headers: {
        "Content-Type": "application/json"
      }
    });
  } catch (err) {
    return new Response(JSON.stringify({
      error: err.message
    }), {
      status: 500,
      headers: {
        "Content-Type": "application/json"
      }
    });
  }
});
