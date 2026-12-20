#pragma once
#include <sstream>
#include "../Source/Tide/Match.h"
struct OpeningRoll {int seat,left,right;};
using RollLog=std::vector<OpeningRoll>;
inline RollLog rollForFirst(tide::Match& m,unsigned seed){
 tide::Opening order(m.count());
 std::mt19937 engine(seed);
 std::uniform_int_distribution<int> die(1,6);
 RollLog rolls;
 int first;
 do {
  OpeningRoll r{order.seat,die(engine),die(engine)};
  rolls.push_back(r);
  first=order.record(r.left+r.right);
 } while(first<0);
 m.setFirstSeat(first);
 return rolls;
}
inline const char* serializeMatch(const tide::Match& m,const RollLog& rolls){
 static std::string result;

 std::ostringstream s;
 auto field=[&](const char* key,auto value){s<<",\""<<key<<"\":"<<value;};
 auto list=[&](const char* key,const auto& items,auto emit){
  s<<",\""<<key<<"\":[";
  bool comma=false;
  for(auto& v:items){if(comma)s<<',';comma=true;emit(v);}
  s<<']';
 };
 auto number=[&](int i){s<<i;};
 s<<"{\"event\":\""<<m.event<<"\"";
 field("actor",m.actor());field("winner",m.winner);field("round",m.round);
 field("firstSeat",m.firstSeat);
 field("die1",m.die1);field("die2",m.die2);
 field("setup",m.setup);
 field("choose",m.choose);field("freeRoads",m.freeRoads);field("played",m.played);
 list("opening",rolls,[&](auto r){s<<'['<<r.seat<<','<<r.left<<','<<r.right<<']';});
 field("robber",m.robber);field("roll",m.roll);field("current",m.current);
 field("canAsk",!m.setup&&m.roll&&!m.forced()&&m.winner<0);
 field("poll",m.polling);field("army",m.army);field("longest",m.longest);
 field("owed",m.owed[m.actor()]);field("deck",m.deck.size());
 list("give",m.give,number);list("take",m.take,number);list("bank",m.bank,number);
 list("rates",tide::Stock{0,1,2,3,4},[&](int i){s<<m.rate(i);});
 list("tiles",m.hexes,[&](auto h){s<<'['<<h.x<<','<<h.y<<','<<h.resource<<','<<h.number<<']';});
 list("sites",m.junctions,[&](auto j){s<<'['<<j.x<<','<<j.y<<','<<j.owner<<','<<j.level<<']';});
 list("edges",m.edges,[&](auto e){s<<'['<<e.a<<','<<e.b<<','<<e.owner<<']';});
 list("ports",m.ports,[&](auto p){auto v=m.portSites(p);s<<'['<<v[0]<<','<<v[1]<<','<<p.type<<']';});
 list("players",m.players,[&](auto p){
  s<<"{\"points\":"<<p.points;
  field("road",p.route);field("army",p.knights);
  list("fresh",p.fresh,number);list("stock",p.stock,number);list("dev",p.dev,number);s<<'}';
 });
 list("moves",m.legal(),[&](auto a){s<<'['<<int(a.kind)<<','<<a.target<<','<<a.other<<']';});
 result=s.str()+"}";
 return result.c_str();
}

