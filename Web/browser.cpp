#include "snapshot.h"
#include "../Training/Table.h"
#include <optional>

static Board layout;
static std::optional<Table> table;
static RollLog rolls;
static Obs obs;

// Derive the policy graph from the same canonical topology used for play.
static Board makeLayout(){
 Board b{};
 tide::Match m;
 for(auto& row:b.incident)for(int& x:row)x=-1;
 for(int t=0;t<19;t++){
  const auto& h=m.hexes[t];
  b.material[t]=h.resource;
  b.number[t]=h.number;
  std::copy(h.corners.begin(),h.corners.end(),b.tiles[t]);
 }
 for(int i=0;i<72;i++){
  b.edges[i][0]=m.edges[i].a;
  b.edges[i][1]=m.edges[i].b;
  for(int v:b.edges[i])for(int& e:b.incident[v])if(e==-1){e=i;break;}
 }
 for(int& p:b.port)p=6;
 for(auto p:m.ports)for(int v:m.portSites(p))b.port[v]=p.type<0?5:p.type;
 return b;
}
extern "C" {
void start(int seats,unsigned seed){
 layout=makeLayout();
 auto& t=table.emplace(layout,seats,0,seed);
 t.boardPtr=&layout;
 rolls=rollForFirst(t.m,seed);
 t.g.c=t.m.firstSeat;
}
int act(int index){
 if(index==-1)return table->advance({},false);
 auto moves=table->m.legal();
 return index>=0 && index<int(moves.size()) && table->advance({},false,&moves[index]);
}
const Obs* observation(){
 auto& t=*table;
 observe(layout,t.g,t.h,obs,&t.trades);
 return &obs;
}
int decide(int k,int x,int a,int b,int c,int d,int e){
 if(k==Deal && table->trades.length>=513)return 0;
 return table->advance({k,x,{a,b,c,d,e}},true);
}
int propose(int a,int b,int c,int d,int e){
 return decide(Ask,-1,a,b,c,d,e);
}
const char* snapshot(){return serializeMatch(table->m,rolls);}
}
