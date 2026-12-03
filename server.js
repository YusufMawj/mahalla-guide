const{Pool}=require('pg'),path=require('path'),express=require('express'),make=require('./app');
const pool=new Pool({connectionString:process.env.DATABASE_URL,ssl:process.env.PGSSL==='1'?{rejectUnauthorized:false}:undefined});
module.exports=function build(pool,secret,base){const app=make(pool,secret);const outer=express();
 outer.disable('x-powered-by');
 outer.use((q,r,n)=>{r.set({'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'strict-origin-when-cross-origin','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:"});n()});
 outer.get('/robots.txt',(q,r)=>r.type('text').send(`User-agent: *\nAllow: /\nDisallow: /api/admin\nSitemap: ${base}/sitemap.xml\n`));
 outer.get('/sitemap.xml',async(q,r)=>{const x=await pool.query("select id from regions where level in('local_unit','village') order by id");
  r.type('xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${base}/</loc></url>${x.rows.map(v=>`<url><loc>${base}/#/r/${v.id}</loc></url>`).join('')}</urlset>`)});
 outer.use(app);outer.use(express.static(path.join(__dirname,'public')));return outer};
if(require.main===module){const secret=process.env.SESSION_SECRET;const base=process.env.PUBLIC_URL||'';
 module.exports(pool,secret,base).listen(process.env.PORT||3000,()=>console.log('up'))}
