import QRCode from 'qrcode'
export default async req=>{const u=new URL(req.url),n=Number(u.searchParams.get('table'));if(!Number.isInteger(n)||n<1||n>30)return new Response('',{status:400});return new Response(await QRCode.toBuffer(u.origin+'/?table='+n,{width:600,margin:4}),{headers:{'Content-Type':'image/png'}})}
