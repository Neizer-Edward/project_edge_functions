import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";


Deno.serve(async (req)=>{
  try {
    if (req.method !== "POST") {
      return new Response(JSON.stringify({
        error: "Only POST requests are accepted"
      }), {
        status: 405,
        headers: {
          "Content-Type": "application/json"
        }
      });
    }

    const { name, email, phone } = await req.json();
    if (!name || !email || !phone) {
      return new Response(JSON.stringify({
        error: "Missing name, email, or phone"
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

    const orgRes = await fetch("https://api.supabase.com/v1/organizations", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${managementApiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        name
      })
    });
    if (!orgRes.ok) {
      const err = await orgRes.text();
      return new Response(JSON.stringify({
        error: "Failed to create organization",
        details: err
      }), {
        status: 400,
        headers: {
          "Content-Type": "application/json"
        }
      });
    }
    const orgData = await orgRes.json();
    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const internalId = crypto.randomUUID();
    const { error: insertError } = await supabase.from("organizations").insert({
      id: internalId,
      supabase_org_id: orgData.id,
      name: orgData.name,
      email,
      phone_number: phone,
      created_at: new Date().toISOString()
    });
    if (insertError) {
      return new Response(JSON.stringify({
        error: "Failed to insert organization",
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
      organization: {
        id: internalId,
        supabase_org_id: orgData.id,
        name: orgData.name,
        email,
        phone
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
