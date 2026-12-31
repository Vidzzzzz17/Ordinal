const {webURL}=require("../shared/navigation.cjs");
function reviewedLink(request, tab){
  if(!request||!tab||request.sourceId!==tab.id||request.sourceUrl!==tab.url||
     tab.loading||tab.error||!["new","background","split"].includes(request.mode)||
     typeof request.url!=="string"||request.url.length>4096)return null;
  const url=webURL(request.url);
  return url?{url,mode:request.mode}:null;
}
function captureMatches(saved,request,tab,privateMode){
  return !privateMode&&!!saved&&!!tab&&typeof request?.token==="string"&&
    saved.token===request.token&&saved.id===tab.id&&saved.url===tab.url&&saved.generation===(tab.navigationGeneration||0)&&
    !tab.loading&&!tab.error;
}
module.exports={reviewedLink,captureMatches};
