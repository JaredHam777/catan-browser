// Before every accepted exchange, remember every seat's full inventory.
// Capacity covers the entire existing 512-decision turn watchdog.
struct Trades {
  int length, requests;
  signed char prior[513][20];
  D void clear(){length=requests=0;}
  D void record(Game& g,int kind){
    if(kind==Ask)requests++;
    else if(kind==Deal){
      for(int j=0;j<g.n;j++)for(int r=0;r<5;r++)
        prior[length][5*j+r]=g.p[j].res[r];
      length++;
    }else if(kind!=Accept&&kind!=Counter&&kind!=Pass&&kind!=Cancel)clear();
  }
  D bool repeats(Game& g,int other){
    for(int i=length-1;i>=0;i--){
      bool same=true;
      for(int j=0;j<g.n&&same;j++)for(int r=0;r<5;r++){
        int q=g.p[j].res[r]+(j==g.c?1:j==other?-1:0)*g.offers[other][r];
        if(q!=prior[i][j*5+r]){same=false;break;}
      }
      if(same)return true;
    }
    return false;
  }
  D int filter(Game& g,Mask& mask){
    if(!mask.kind[Deal])return 0;
    int rejected=0;mask.kind[Deal]=0;
    for(int j=0;j<g.n;j++)if(mask.deal[j]){
      if(repeats(g,j)){mask.deal[j]=0;rejected++;}
      else mask.kind[Deal]=1;
    }
    // Neural offers bind only after polling and loop filtering. Leave
    // every eligible partner selectable, or Cancel alone if none remain.
    mask.kind[Cancel]=!mask.kind[Deal];
    return rejected;
  }
};
static_assert(sizeof(Trades)==2567*4,"trade storage");
#ifdef __CUDACC__
extern "C" __global__ void trade_test(Board* b,int* passed){
  if(threadIdx.x||blockIdx.x)return;
  Game g{};g.n=3;g.c=0;g.poll=1;g.winner=g.reply=-1;
  Trades mem;mem.clear();Mask m;
  g.p[0].res[0]=1;g.p[1].res[1]=1;g.p[1].res[2]=1;g.p[2].res[0]=1;
  int first[5]={-1,1},second[5]={0,-1,1};
  mem.record(g,Deal);g.exchange(1,first);
  for(int j=1;j<=2;j++)for(int r=0;r<5;r++)g.offers[j][r]=-first[r];
  for(int r=0;r<5;r++)g.ask[r]=-first[r];
  g.legal(*b,m);mem.filter(g,m);
  passed[0]=!m.deal[1]&&m.deal[2]&&m.kind[Deal]&&!m.kind[Cancel];
  mem.record(g,Deal);g.exchange(1,second);
  for(int r=0;r<5;r++)g.offers[1][r]=-first[r]-second[r];
  for(int r=0;r<5;r++)g.ask[r]=-first[r]-second[r];
  g.legal(*b,m);mem.filter(g,m);
  passed[1]=!m.deal[1]&&!m.kind[Deal]&&m.kind[Cancel];
  mem.record(g,Claim);g.legal(*b,m);mem.filter(g,m);
  passed[2]=m.deal[1]&&m.kind[Deal]&&!m.kind[Cancel];
}
#endif
