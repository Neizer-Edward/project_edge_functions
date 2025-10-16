import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { topazSchemaSQL } from "./topaz_schema.ts";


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

    const { organization_project_id } = await req.json();
    if (!organization_project_id) {
      return new Response(JSON.stringify({
        error: "Missing organization_project_id"
      }), {
        status: 400,
        headers: {
          "Content-Type": "application/json"
        }
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const managementApiKey = Deno.env.get("MANAGEMENT_API_KEY");
    if (!supabaseUrl || !serviceRoleKey || !managementApiKey) {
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
    const { data: project, error: fetchError } = await controlDb.from("organization_projects").select("supabase_project_id, db_password").eq("id", organization_project_id).single();
    if (fetchError || !project) {
      return new Response(JSON.stringify({
        error: "Project not found in control DB",
        details: fetchError?.message
      }), {
        status: 404,
        headers: {
          "Content-Type": "application/json"
        }
      });
    }
    
    const { supabase_project_id: projectRef, db_password: dbPassword } = project;
    if (!projectRef || !dbPassword) {
      return new Response(JSON.stringify({
        error: "Project missing supabase_project_id or db_password"
      }), {
        status: 500,
        headers: {
          "Content-Type": "application/json"
        }
      });
    }
    
    const res = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/database/query`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${managementApiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        query: topazSchemaSQL
      })
    });
    if (!res.ok) {
      const errText = await res.text();
      return new Response(JSON.stringify({
        error: "Failed to execute SQL",
        details: errText
      }), {
        status: 500,
        headers: {
          "Content-Type": "application/json"
        }
      });
    }

    const dbConnectionString = `postgresql://postgres:${dbPassword}@${projectRef}.supabase.co:5432/postgres`;
    const { error: updateError } = await controlDb.from("organization_projects").update({
      status: "active",
      db_connection: dbConnectionString
    }).eq("id", organization_project_id);
    if (updateError) {
      return new Response(JSON.stringify({
        error: "Failed to update project status",
        details: updateError.message
      }), {
        status: 500,
        headers: {
          "Content-Type": "application/json"
        }
      });
    }

    return new Response(JSON.stringify({
      message: "Topaz tables created successfully",
      projectRef
    }), {
      status: 200,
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


/* To invoke locally:

  1. Run `supabase start` (see: https://supabase.com/docs/reference/cli/supabase-start)
  2. Make an HTTP request:

  curl -i --location --request POST 'http://127.0.0.1:54321/functions/v1/loc-create-organization-project-table' \
    --header 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0' \
    --header 'Content-Type: application/json' \
    --data '{"name":"Functions"}'

*/
