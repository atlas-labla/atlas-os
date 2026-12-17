/* Cloudflare Worker for Atlas AI. Set OPENAI_API_KEY as a Worker Secret.
   Set OPENAI_MODEL as a non-secret variable to a Responses API-compatible model. */
const cors = origin => ({
  'Access-Control-Allow-Origin': origin || '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Vary': 'Origin'
});
export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const headers = cors(origin);
    if (request.method === 'OPTIONS') return new Response(null, { headers });
    const allowed = (env.ALLOWED_ORIGIN || '').split(',').map(x=>x.trim()).filter(Boolean);
    if (allowed.length && !allowed.includes(origin)) return Response.json({error:'Origin not allowed'}, {status:403,headers});
    const url = new URL(request.url);
    if (url.pathname !== '/chat' || request.method !== 'POST') return Response.json({error:'Not found'}, {status:404,headers});
    if (!env.OPENAI_API_KEY) return Response.json({error:'Worker is missing OPENAI_API_KEY secret'}, {status:503,headers});
    let body; try { body = await request.json(); } catch { return Response.json({error:'Invalid JSON'}, {status:400,headers}); }
    const message = typeof body.message === 'string' ? body.message.trim().slice(0,4000) : '';
    if (!message) return Response.json({error:'Message is required'}, {status:400,headers});
    const history = Array.isArray(body.history) ? body.history.slice(-12).filter(m=>['user','assistant'].includes(m.role)&&typeof m.text==='string').map(m=>({role:m.role,content:m.text.slice(0,4000)})) : [];
    const input = [...history, {role:'user',content:message}];
    try {
      const upstream = await fetch('https://api.openai.com/v1/responses', {method:'POST',headers:{'Authorization':`Bearer ${env.OPENAI_API_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({model:env.OPENAI_MODEL || 'gpt-5.4-mini',instructions:'Ты Atlas AI — спокойный, точный персональный помощник внутри приложения Atlas OS. Отвечай на русском, структурированно и без выдумок. У тебя нет доступа к данным приложения и ты не можешь создавать, менять или удалять записи. Не утверждай обратного. Если пользователь просит выполнить действие, объясни, что пока можешь подготовить инструкцию или черновик. Не запрашивай секреты и API-ключи.',input,max_output_tokens:900})});
      const result = await upstream.json();
      if (!upstream.ok) return Response.json({error:result.error?.message || 'OpenAI API request failed'}, {status:502,headers});
      const reply = (result.output||[]).flatMap(item=>item.content||[]).filter(c=>c.type==='output_text').map(c=>c.text).join('\n').trim();
      return Response.json({reply:reply||'Не удалось сформировать ответ.'},{headers});
    } catch { return Response.json({error:'AI service unavailable'}, {status:502,headers}); }
  }
};
