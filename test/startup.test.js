import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {existsSync, mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import net from 'node:net';
import {setTimeout as wait} from 'node:timers/promises';
import {chromium} from 'playwright-core';

const chrome=process.env.ATTNWALL_CHROME||(process.platform==='win32'?'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe':'/usr/bin/google-chrome');

test('mobile startup remains visible when the app cannot start', {skip:!existsSync(chrome)}, async()=>{
  const socket=net.createServer();
  await new Promise(resolve=>socket.listen(0,'127.0.0.1',resolve));
  const port=socket.address().port;
  await new Promise(resolve=>socket.close(resolve));
  const origin=`http://127.0.0.1:${port}`;
  const dir=mkdtempSync(join(tmpdir(),'attnwall-startup-'));
  const child=spawn(process.execPath,[resolve('src/server.js')],{cwd:dir,env:{...process.env,ATTNWALL_PORT:String(port),ATTNWALL_LOCAL_CONNECTOR:'0'},stdio:'ignore',windowsHide:true});
  let browser;
  let release;
  try{
    let ready=false;
    for(let attempt=0;attempt<70;attempt++){
      try{if((await fetch(origin+'/api/health')).ok){ready=true;break;}}catch{}
      await wait(100);
    }
    assert.ok(ready,'Server startup');
    browser=await chromium.launch({executablePath:chrome,headless:true,args:['--no-sandbox','--disable-gpu']});
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await page.goto(origin);
    await page.locator('#login').waitFor({state:'visible'});
    assert.equal(await page.locator('#startup').isVisible(),false);

    await page.route('**/app.js',route=>route.abort());
    await page.reload();
    assert.equal(await page.locator('#startup').isVisible(),true,'A failed script leaves recovery instructions visible');
    await page.getByText('应用脚本加载失败，请检查网络后重新加载。').waitFor();
    assert.equal(await page.getByRole('button',{name:'重新加载'}).isVisible(),true);
    await page.unroute('**/app.js');

    const stalled=new Promise(resolve=>{release=resolve;});
    await page.route('**/api/state',async route=>{await stalled;await route.continue().catch(()=>{});});
    await page.goto(origin,{waitUntil:'domcontentloaded'});
    assert.equal(await page.locator('#startup').isVisible(),true,'A pending connection leaves recovery instructions visible');
    await page.getByText('应用已启动，正在连接服务器…').waitFor();
    release();
    await page.locator('#login').waitFor({state:'visible'});
    assert.equal(await page.locator('#startup').isVisible(),false);
  }finally{
    release?.();
    await browser?.close();
    child.kill();
    if(child.exitCode===null)await Promise.race([new Promise(resolve=>child.once('exit',resolve)),wait(3000)]);
    rmSync(dir,{recursive:true,force:true,maxRetries:10,retryDelay:150});
  }
});
