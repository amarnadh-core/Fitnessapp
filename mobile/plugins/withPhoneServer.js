const {withAndroidManifest,withDangerousMod,AndroidConfig}=require('expo/config-plugins');
const fs=require('node:fs/promises');
const path=require('node:path');
const {isIPv4}=require('node:net');

// The local phone build uses HTTP on a single LAN host. HTTPS builds use Android defaults.
module.exports=function withPhoneServer(config){
  const base=process.env.EXPO_PUBLIC_API_URL;
  if(!base || !base.startsWith('http://'))return config;
  const {hostname}=new URL(base);
  if(!isIPv4(hostname) || !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.)/.test(hostname)){
    throw new Error('Use HTTPS for a server outside the local network.');
  }
  config=withAndroidManifest(config,mod=>{
    const app=AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    app.$['android:networkSecurityConfig']='@xml/phone_network';
    return mod;
  });
  return withDangerousMod(config,['android',async mod=>{
    const folder=path.join(mod.modRequest.platformProjectRoot,'app/src/main/res/xml');
    await fs.mkdir(folder,{recursive:true});
    await fs.writeFile(path.join(folder,'phone_network.xml'),`<network-security-config>
  <base-config cleartextTrafficPermitted="false"/>
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">${hostname}</domain>
  </domain-config>
</network-security-config>\n`);
    return mod;
  }]);
};
