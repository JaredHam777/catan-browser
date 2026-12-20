#include "browser.cpp"
#include <cassert>

int main(){
 for(int n:{2,3,4})for(int replies=0;replies<(1<<(n-1));replies++){
  start(n,42);
  auto& t=*table;
  int c=t.g.c;
  t.m.setup=false;t.g.picks=2*n;t.m.roll=t.g.roll=6;
  for(int i=0;i<n;i++){
   int r=i==c?0:1;
   t.m.players[i].stock[r]=t.g.p[i].res[r]=1;
   t.m.bank[r]--;t.g.supply[r]--;
  }
  assert(propose(-1,1,0,0,0));
  for(int j=1;j<n;j++){
   assert(!observation()->mask.kind[Deal]);
   assert(decide((replies>>(j-1))&1?Accept:Pass,-1,0,0,0,0,0));
  }
  auto& mask=observation()->mask;
  assert(mask.kind[Deal]==int(replies!=0) && mask.kind[Cancel]==int(!replies));
  auto human=t.m.legal();
  assert(human.back().kind==tide::Kind::Cancel);
  int choice=-1;
  for(int j=1;j<n;j++){
   assert(mask.deal[j]==((replies>>(j-1))&1));
   if(mask.deal[j])choice=j;
  }
  assert(decide(replies?Deal:Cancel,choice,0,0,0,0,0));
  assert(t.m.players[c].stock[1]==int(replies!=0));
  if(replies)assert(t.m.players[(c+choice)%n].stock[0]==1);
 }
}
