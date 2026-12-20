#include "snapshot.h"
#include "../Source/Tide/BoardBalance.h"
#include <optional>
static std::optional<tide::Match> game;

extern "C" {
void start(int seats,unsigned seed){
 auto& m=game.emplace(seats,seed);
 int tiles[19][6],edges[72][2],materials[19],tokens[19],terrain[19],numbers[19];
 for(int i=0;i<19;i++){
  auto& h=m.hexes[i];
  std::copy(h.corners.begin(),h.corners.end(),tiles[i]);
  materials[i]=h.resource;
  tokens[i]=h.number;
 }
 for(int i=0;i<72;i++){
  edges[i][0]=m.edges[i].a;
  edges[i][1]=m.edges[i].b;
 }
 tide_map::Score score{};
 tide_map::shuffle(tiles,edges,materials,tokens,seed,terrain,numbers,score);
 for(int i=0;i<19;i++){
  m.hexes[i].resource=terrain[i];
  m.hexes[i].number=numbers[i];
 }
 tide::Opening order(m.count());
 std::mt19937 engine(seed);
 std::uniform_int_distribution<int> die(1,6);
 int first;
 do {first=order.record(die(engine)+die(engine));} while(first<0);
 m.setFirstSeat(first);
}
int act(int index){
 if(index==-1)return game->apply(game->bot());
 auto moves=game->legal();
 return index>=0 && index<int(moves.size()) && game->apply(moves[index]);
}
int propose(int a,int b,int c,int d,int e){
 tide::Stock terms{a,b,c,d,e},pay{},get{};
 for(int i=0;i<5;i++){
  pay[i]=std::max(0,-terms[i]);
  get[i]=std::max(0,terms[i]);
 }
 return game->ask(pay,get);
}
const char* snapshot(){return serializeMatch(*game);}
}
