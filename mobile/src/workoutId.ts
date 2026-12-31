// Web Crypto randomUUID requires HTTPS. getRandomValues is available on LAN HTTP too.
export function workoutId(bytes:Uint8Array) {
  if(bytes.length!==16)throw new Error('Expected 16 random bytes');
  bytes[6]=(bytes[6]&15)|64;
  bytes[8]=(bytes[8]&63)|128;
  const hex=Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}
