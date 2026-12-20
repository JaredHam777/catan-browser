#include "snapshot.h"
#include <cassert>
#include <set>

int main(){
 for(int n=2;n<=4;n++){
  std::set<int> starters;
  bool tie=false;
  for(unsigned seed=1;seed<=200;seed++){
   tide::Match m(n,seed);
   auto rolls=rollForFirst(m,seed);
   std::set<int> eligible;
   for(int i=0;i<n;i++)eligible.insert(i);
   size_t cursor=0;
   do {
    int high=0;
    std::set<int> leaders;
    for(int seat:eligible){
     auto r=rolls.at(cursor++);
     assert(r.seat==seat && r.left>=1 && r.left<=6 && r.right>=1 && r.right<=6);
     int total=r.left+r.right;
     if(total>high){leaders.clear();high=total;}
     if(total==high)leaders.insert(seat);
    }
    eligible=leaders;
    tie|=eligible.size()>1;
   }while(eligible.size()>1);
   assert(cursor==rolls.size());
   int first=*eligible.begin();
   starters.insert(first);
   assert(first==m.firstSeat);
   for(int i=0;i<2*n;i++){
    int seat=(first+std::min(i,2*n-1-i))%n;
    assert(m.actor()==seat);
    assert(m.apply(m.legal().at(0)));
    assert(m.actor()==seat);
    assert(m.apply(m.legal().at(0)));
   }
   assert(!m.setup && m.actor()==first);
  }
  assert(tie && int(starters.size())==n);
 }
}
