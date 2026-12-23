const {test}=require('node:test');const assert=require('node:assert/strict');const {blocked,destination}=require('../shared/browser.cjs');
test('blocks tracking hosts and subdomains without blocking lookalikes',()=>{assert.equal(blocked('https://ad.doubleclick.net/collect'),true);assert.equal(blocked('https://doubleclick.net'),true);assert.equal(blocked('https://notdoubleclick.net'),false);assert.equal(blocked('https://doubleclick.net.example.org'),false);assert.equal(blocked('bad input'),false);});
test('routes queries and websites; rejects privileged schemes',()=>{assert.equal(destination('hello world'),'https://duckduckgo.com/?q=hello%20world');assert.equal(destination('example.com/path'),'https://example.com/path');assert.equal(destination('https://example.com'),'https://example.com/');for(const u of ['javascript:alert(1)','file:///etc/passwd','data:text/html,test','about:blank','intent://test'])assert.equal(destination(u),'');assert.equal(destination(''), '');});

test('explicit host ports and bracketed IPv6 never reach a search provider',()=>{
 for(const [input,expected] of [
  ['example.com:8443/path','https://example.com:8443/path'],
  ['localhost:3000','https://localhost:3000/'],
  ['127.0.0.1:8080?test=yes','https://127.0.0.1:8080/?test=yes'],
  ['[::1]:8080/','https://[::1]:8080/'],
  ['[2001:db8::1]','https://[2001:db8::1]/']
 ])assert.equal(destination(input),expected);
 for(const input of ['example.com:65536','localhost:99999','[gg::1]:8080','[::1]:99999','javascript:alert(1)','data:text/html,test','file:///etc/passwd'])assert.equal(destination(input),'');
 assert.equal(destination('documentation search'),'https://duckduckgo.com/?q=documentation%20search');
});
