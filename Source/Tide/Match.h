#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <map>
#include <random>
#include <string>
#include <utility>
#include <vector>
#include <numeric>
namespace tide {
using Stock=std::array<int,5>;
inline constexpr std::array<const char*,5> resources{"Brick","Lumber","Ore","Grain","Wool"};
inline constexpr std::array<const char*,5> cards{"Knight","Road Building","Year of Plenty","Monopoly","Victory Point"};
inline int sum(const Stock& a){return std::accumulate(a.begin(),a.end(),0);}
enum class Kind { Claim,Road,Upgrade,Trade,End,Roll,Buy,Play,Discard,Move,Steal,Pick,Offer,Accept,Decline,Deal,Cancel };
struct Action {
 Kind kind=Kind::End;
 int target=-1,other=-1;
 bool operator==(const Action&)const=default;
};
struct Hex {double x,y;int resource,number;std::array<int,6> corners;};
struct Junction {double x,y;int owner=-1,level=0;};
struct Edge {int a,b,owner=-1;};
struct Player {Stock stock{},dev{},fresh{};int points=0,knights=0,route=0;};
struct Port {int tile,side,type;};
struct Opening {
 int seat=0;
 std::array<int,4> scores{};
 bool tied=false;
 explicit Opening(int n):size(n){}
 int record(int total){
  scores[seat]=total;
  for(int i=seat+1;i<size;i++)if(!scores[i]){seat=i;return -1;}
  int high=*std::max_element(scores.begin(),scores.end());
  seat=int(std::find(scores.begin(),scores.end(),high)-scores.begin());
  if(std::count(scores.begin(),scores.end(),high)==1)return seat;
  tied=true;
  for(int& score:scores)score=score==high?0:-1;
  return -1;
 }
private:
 int size;
};
class Match {
public:
 static constexpr int goal=10,hutLimit=5,towerLimit=4,roadLimit=15;
 static constexpr Stock claimCost{1,1,0,1,1},roadCost{1,1,0,0,0},upgradeCost{0,0,3,2,0},devCost{0,0,1,1,1};
 std::vector<Hex> hexes;
 std::vector<Junction> junctions;
 std::vector<Edge> edges;
 std::vector<Player> players;
 std::vector<int> deck;
 std::vector<Port> ports{{16,3,-1},{17,2,3},{15,1,2},{11,1,-1},{2,1,4},{1,0,-1},{0,5,-1},{7,5,0},{12,4,1}};
 Stock bank{19,19,19,19,19};
 int firstSeat=0;
 void setFirstSeat(int seat){
  if(!setup||picks||anchor>=0||seat<0||seat>=count())return;
  current=firstSeat=seat;
  event="Player "+std::to_string(seat+1)+" starts.";
 }
 int current=0,winner=-1,roll=0,round=1,die1=0,die2=0,robber=9;
 int anchor=-1,freeRoads=0,choose=0,longest=-1,army=-1,respond=-1;
 bool setup=true,movePawn=false,stealing=false,played=false;
 std::array<int,4> owed{};
 Stock give{},take{};
 std::string event="Player 1 places a settlement.";
 explicit Match(int seats=3,unsigned seed=1):players(std::clamp(seats,2,4)),random(seed){
  makeBoard();
  for(int i=0;i<5;i++)deck.insert(deck.end(),Stock{14,2,2,2,5}[i],i);
  std::shuffle(deck.begin(),deck.end(),random);
 }
 int count()const{return int(players.size());}
 int actor()const{
  if(respond>=0)return respond;
  for(int i=0;i<count();i++)if(owed[i])return i;
  return current;
 }
 std::array<int,2> portSites(Port port)const{
  const auto& corners=hexes[port.tile].corners;
  return {corners[port.side],corners[(port.side+1)%6]};
 }
 int rate(int r)const{
  int best=4;
  for(auto port:ports)for(int site:portSites(port)){
   if(junctions[site].owner!=current)continue;
   if(port.type==r)return 2;
   if(port.type==-1)best=3;
  }
  return best;
 }
 // Offers are always stored from the active player's perspective.
 bool polling=false;
 std::array<Stock,4> payments{},receipts{};
 bool validOffer(int partner,Stock pay,Stock get,bool open=false)const{
  if(partner<0||partner>=count()||partner==current)return false;
  for(int r=0;r<5;r++){
   if(pay[r]<0||get[r]<0||(pay[r]&&get[r])||pay[r]>players[current].stock[r]||
      get[r]>(open?19:players[partner].stock[r]))return false;
  }
  if(!open)return sum(pay)&&sum(get);
  if(!sum(pay)||!sum(get))return false;
  for(int j=0;j<count();j++)if(j!=current){
   bool funded=true;for(int r=0;r<5;r++)if(get[r]>players[j].stock[r])funded=false;
   if(funded)return true;
  }
  return false;
 }
 bool ask(Stock pay,Stock get){
  int first=(current+1)%count();
  if(winner>=0||setup||!roll||forced()||!validOffer(first,pay,get,true))return false;
  polling=true;respond=first;give=pay;take=get;payments={};receipts={};
  event="Player "+std::to_string(current+1)+" asked the table.";return true;
 }
 void advanceReply(){
  respond=(respond+1)%count();
  if(respond==current){respond=-1;event="All players replied.";}
 }
 bool reply(Stock pay,Stock get){
  if(!polling||respond<0||pay!=give||get!=take||!validOffer(respond,pay,get))return false;
  payments[respond]=pay;receipts[respond]=get;
  event="Player "+std::to_string(respond+1)+" made an offer.";
  advanceReply();return true;
 }
 bool proposal(int seat,Stock offered,Stock wanted){
  if(winner>=0||setup||!roll||forced()||seat<0||seat>=count()||seat==current||!sum(offered)||!sum(wanted))return false;
  for(int i=0;i<5;i++)if(offered[i]<0||wanted[i]<0||(offered[i]&&wanted[i])||
    offered[i]>players[current].stock[i]||wanted[i]>players[seat].stock[i])return false;
  respond=seat;give=offered;take=wanted;event="Trade proposed to player "+std::to_string(seat+1)+".";return true;
 }
 bool forced()const{return polling||respond>=0||movePawn||stealing||freeRoads||choose;}
    bool claimSiteOpen(int j) const {
        if (j < 0 || j >= static_cast<int>(junctions.size()) || junctions[j].owner != -1) return false;
        for (const Edge& edge : edges) {
            if (edge.a == j && junctions[edge.b].owner != -1) return false;
            if (edge.b == j && junctions[edge.a].owner != -1) return false;
        }
        return true;
    }

    int hutsRemaining(int seat) const { return hutLimit - structures(seat, 1); }
    int towersRemaining(int seat) const { return towerLimit - structures(seat, 2); }
    int roadsRemaining(int seat) const {
        return roadLimit - static_cast<int>(std::count_if(edges.begin(), edges.end(),
            [seat](const Edge& edge) { return edge.owner == seat; }));
    }

 std::vector<Action> legal() const {
  using K=Kind;
  std::vector<Action> out;
  if(winner>=0)return out;
  int who=actor();auto& p=players[who];
  if(polling){
   if(respond>=0){
    if(validOffer(respond,give,take))out.push_back({K::Accept});
    out.push_back({K::Decline});
   }else{
    for(int j=0;j<count();j++)if(payments[j]==give&&receipts[j]==take&&validOffer(j,payments[j],receipts[j]))out.push_back({K::Deal,j});
    out.push_back({K::Cancel});
   }
   return out;
  }
  if(respond>=0)return {{K::Accept},{K::Decline}};
  if(owed[who]){
   for(int r=0;r<5;r++)if(p.stock[r])out.push_back({K::Discard,r});
   return out;
  }
  if(movePawn){
   for(int i=0;i<19;i++)if(i!=robber)out.push_back({K::Move,i});
   return out;
  }
  if(stealing){
   for(int j:hexes[robber].corners){
    int o=junctions[j].owner;
    if(o>=0&&o!=current&&sum(players[o].stock)&&std::find(out.begin(),out.end(),Action{K::Steal,o})==out.end())out.push_back({K::Steal,o});
   }
   return out;
  }
  if(choose){
   for(int r=0;r<5;r++)if(choose<0||bank[r])out.push_back({K::Pick,r});
   return out;
  }
  if(roadsRemaining(who)&&(anchor>=0||freeRoads||(!setup&&roll&&affords(p.stock,roadCost)))){
   for(int i=0;i<int(edges.size());i++){
    auto e=edges[i];
    if(e.owner<0&&(anchor>=0?(e.a==anchor||e.b==anchor):(canExtend(e.a)||canExtend(e.b))))out.push_back({K::Road,i});
   }
  }
  if(anchor>=0||freeRoads)return out;
  if(!setup&&!played)for(int i=0;i<4;i++)if(p.dev[i]>p.fresh[i]&&(i!=1||roadsRemaining(who))&&(i!=2||sum(bank)))out.push_back({K::Play,i});
  if(!setup&&!roll){out.push_back({K::Roll});return out;}
  for(int j=0;j<int(junctions.size());j++){
   auto& n=junctions[j];
   if(claimSiteOpen(j)&&(setup||(hutsRemaining(who)&&hasRoad(j)&&affords(p.stock,claimCost))))out.push_back({K::Claim,j});
   if(!setup&&n.owner==who&&n.level==1&&towersRemaining(who)&&affords(p.stock,upgradeCost))out.push_back({K::Upgrade,j});
  }
  if(setup)return out;
  if(!deck.empty()&&affords(p.stock,devCost))out.push_back({K::Buy});
  for(int r=0;r<5;r++)if(p.stock[r]>=rate(r))for(int k=0;k<5;k++)if(r!=k&&bank[k])out.push_back({K::Trade,r,k});
  out.push_back({K::End});return out;
 }
 bool apply(Action action){
  using K=Kind;
  auto options=legal();
  if(std::find(options.begin(),options.end(),action)==options.end())return false;
  int who=actor(),i=action.target,k=action.other;
  auto& p=players[who];
  event="Player "+std::to_string(who+1)+" ";
  auto charge=[&](Stock price){for(int r=0;r<5;r++){p.stock[r]-=price[r];bank[r]+=price[r];}};
  switch(action.kind){
   case K::Claim:
    junctions[i].owner=who;junctions[i].level=1;p.points++;
    if(setup){
     anchor=i;
     if(picks>=count())for(auto& h:hexes)if(h.resource<5&&std::find(h.corners.begin(),h.corners.end(),i)!=h.corners.end())draw(who,h.resource);
    }else charge(claimCost);
    event+="built a settlement.";awards();break;
   case K::Road:
    edges[i].owner=who;
    if(setup){
     anchor=-1;++picks;
     current=(firstSeat+(picks<count()?picks:2*count()-1-picks))%count();
     if(picks==2*count()){setup=false;current=firstSeat;}
    }else if(freeRoads)freeRoads--;else charge(roadCost);
    event+="built a road.";awards();break;
   case K::Upgrade:charge(upgradeCost);junctions[i].level=2;p.points++;event+="built a city.";break;
   case K::Roll:
    die1=1+int(random()%6);die2=1+int(random()%6);roll=die1+die2;
    event+="rolled "+std::to_string(roll)+".";
    if(roll==7){
     movePawn=true;
     for(int j=0;j<count();j++)if(sum(players[j].stock)>7)owed[j]=sum(players[j].stock)/2;
    }else produce();
    break;
   case K::Discard:p.stock[i]--;bank[i]++;owed[who]--;event+="discarded a card.";break;
   case K::Move:robber=i;movePawn=false;stealing=true;if(legal().empty())stealing=false;event+="moved the robber.";break;
   case K::Steal:{
    auto& victim=players[i].stock;int n=int(random()%sum(victim));
    for(int r=0;r<5;r++)if((n-=victim[r])<0){victim[r]--;p.stock[r]++;break;}
    stealing=false;event+="stole a resource.";break;
   }
   case K::Buy:{
    charge(devCost);int card=deck.back();deck.pop_back();p.dev[card]++;p.fresh[card]++;
    if(card==4)p.points++;
    event+="bought a development card.";break;
   }
   case K::Play:
    p.dev[i]--;played=true;event+="played "+std::string(cards[i])+".";
    if(i==0){p.knights++;movePawn=true;awards();}
    if(i==1)freeRoads=2;
    if(i==2)choose=(std::min)(2,sum(bank));
    if(i==3)choose=-1;
    break;
   case K::Pick:{
    int prior=p.stock[i];
    if(choose>0){draw(who,i);choose--;}
    else{
     for(auto& other:players)if(&other!=&p){
      p.stock[i]+=other.stock[i];
      other.stock[i]=0;
     }
     choose=0;
    }
    int gained=p.stock[i]-prior;
    event+="collected "+std::to_string(gained)+" "+resources[i]+".";
    break;
   }
   case K::Trade:p.stock[i]-=rate(i);bank[i]+=rate(i);draw(who,k);event+="traded for "+std::string(resources[k])+".";break;
   case K::Deal:
    for(int r=0;r<5;r++){
     int delta=receipts[i][r]-payments[i][r];
     p.stock[r]+=delta;players[i].stock[r]-=delta;
    }
    polling=false;event+="traded with Player "+std::to_string(i+1)+".";break;
   case K::Cancel:polling=false;event+="closed the offers.";break;
   case K::Accept:
    if(polling)return reply(give,take);
    for(int r=0;r<5;r++){players[current].stock[r]+=take[r]-give[r];p.stock[r]+=give[r]-take[r];}
    respond=-1;event+="accepted the trade.";break;
   case K::Decline:event+="passed.";if(polling)advanceReply();else respond=-1;break;
   case K::End:
    p.fresh={};played=false;current=(current+1)%count();if(current==firstSeat)round++;
    die1=die2=roll=0;event+="ended the turn.";break;
   default:return false;
  }
  if(freeRoads&&legal().empty())freeRoads=0;
  if(players[current].points>=goal){winner=current;event+=" Player "+std::to_string(current+1)+" wins!";}
  return true;
 }
 Action bot() const {
  using K=Kind;auto moves=legal();Action best;double top=-100;
  auto& p=players[actor()];
  for(auto a:moves){
   int i=a.target;double score=0;
   switch(a.kind){
    case K::Claim:score=30+siteValue(i);break;
    case K::Road:{
     auto e=edges[i];int d=(std::min)(expansionDistance(e.a,i),expansionDistance(e.b,i));
     score=d<=15?8.0/d:-1;break;
    }
    case K::Upgrade:score=45+siteValue(i);break;
    case K::Play:score=15;break;
    case K::Buy:score=6;break;
    case K::Roll:score=10;break;
    case K::Discard:score=p.stock[i];break;
    case K::Pick:score=-p.stock[i];if(choose<0)for(auto& q:players)score+=q.stock[i];break;
    case K::Move:for(int j:hexes[i].corners){auto n=junctions[j];score+=n.level*(n.owner==current?-10:1);}break;
    case K::Steal:score=sum(players[i].stock);break;
    case K::Trade:score=p.stock[i]>=rate(i)&&p.stock[a.other]==0?1:-1;break;
    case K::Offer:score=!sum(give)?1.0-sum(take)+(p.stock[i]==0?.5:0):sum(give)-1.0+.1*p.stock[i];break;
    case K::Accept:score=sum(give)-sum(take);break;
    default:break;
   }
   if(score>top){top=score;best=a;}
  }
  return best;
 }
private:
 std::mt19937 random;
 int picks=0;
 void draw(int seat,int r){if(bank[r]){bank[r]--;players[seat].stock[r]++;}}
 void produce(){
  std::array<Stock,4> need{};
  for(int i=0;i<19;i++)if(i!=robber&&hexes[i].number==roll){
   for(int j:hexes[i].corners){auto n=junctions[j];if(n.owner>=0)need[n.owner][hexes[i].resource]+=n.level;}
  }
  for(int r=0;r<5;r++){
   int total=0,seats=0;
   for(auto& a:need){total+=a[r];if(a[r])seats++;}
   if(total>bank[r]&&seats>1)continue;
   for(int j=0;j<count();j++)for(int n=0;n<need[j][r];n++)draw(j,r);
  }
 }
 int trail(int player,int node,std::array<bool,72>& used,int depth)const{
  if(depth&&junctions[node].owner>=0&&junctions[node].owner!=player)return depth;
  int best=depth;
  for(int i=0;i<int(edges.size());i++){
   auto e=edges[i];if(used[i]||e.owner!=player||(e.a!=node&&e.b!=node))continue;
   used[i]=true;best=(std::max)(best,trail(player,e.a+e.b-node,used,depth+1));used[i]=false;
  }
  return best;
 }
 void awards(){
  std::array<bool,72> used{};
  for(int i=0;i<count();i++){
   players[i].route=0;
   for(auto e:edges)if(e.owner==i)for(int j:{e.a,e.b})players[i].route=(std::max)(players[i].route,trail(i,j,used,0));
  }
  auto update=[&](int& holder,int minimum,int Player::*field){
   int lead=minimum-1,candidate=-1;
   for(int j=0;j<count();j++){
    int value=players[j].*field;
    if(value>lead){lead=value;candidate=j;}else if(value==lead)candidate=-1;
   }
   if(holder>=0&&players[holder].*field==lead&&lead>=minimum)return;
   if(holder>=0)players[holder].points-=2;
   holder=candidate;
   if(holder>=0)players[holder].points+=2;
  };
  update(longest,5,&Player::route);update(army,3,&Player::knights);
 }
    int structures(int seat, int level) const {
        return static_cast<int>(std::count_if(junctions.begin(), junctions.end(),
            [seat, level](const Junction& junction) { return junction.owner == seat && junction.level == level; }));
    }

    void makeBoard() {
        constexpr double unitX = 43.30127018922193;
        constexpr double unitY = 25.0;
        constexpr std::array<int, 6> dx{0, 1, 1, 0, -1, -1};
        constexpr std::array<int, 6> dy{-2, -1, 1, 2, 1, -1};
        constexpr std::array<int, 5> rowLengths{3, 4, 5, 4, 3};
        const int materials[]={0,3,4, 1,2,3,4, 3,1,5,1,2, 3,0,4,0, 2,4,1};
        const int numbers[]={5,6,11, 8,3,4,5, 9,11,0,3,8, 12,6,4,10, 10,2,9};
        std::map<std::pair<int, int>, int> corners;
        std::map<std::pair<int, int>, int> links;
        int tile = 0;
        for (int row = 0; row < static_cast<int>(rowLengths.size()); ++row) {
            for (int col = 0; col < rowLengths[row]; ++col, ++tile) {
                const int gridX = 2 * col - (rowLengths[row] - 1);
                const int gridY = 3 * (row - 2);
                Hex hex{gridX * unitX, gridY * unitY, materials[tile], numbers[tile], {}};
                for (int k = 0; k < 6; ++k) {
                    const int x = gridX + dx[k];
                    const int y = gridY + dy[k];
                    const auto [it, inserted] = corners.emplace(std::make_pair(x, y), static_cast<int>(junctions.size()));
                    if (inserted) junctions.push_back({x * unitX, y * unitY});
                    hex.corners[k] = it->second;
                }
                for (int k = 0; k < 6; ++k) {
                    const int a = hex.corners[k], b = hex.corners[(k + 1) % 6];
                    if (links.emplace(std::minmax(a, b), static_cast<int>(edges.size())).second)
                        edges.push_back({a, b});
                }
                hexes.push_back(hex);
            }
        }
    }

    static int shortfall(const Stock& stock, const Stock& cost) {
        int total = 0;
        for (int r = 0; r < 5; ++r) total += (std::max)(0, cost[r] - stock[r]);
        return total;
    }

    static bool affords(const Stock& stock, const Stock& cost) { return shortfall(stock, cost) == 0; }

    static void pay(Stock& stock, const Stock& cost) {
        for (int r = 0; r < 5; ++r) stock[r] -= cost[r];
    }

    bool hasRoad(int j) const {
        for (const Edge& edge : edges)
            if (edge.owner == current && (edge.a == j || edge.b == j)) return true;
        return false;
    }

    bool canExtend(int j) const {
        const int owner = junctions[j].owner;
        return owner == current || (owner == -1 && hasRoad(j));
    }

    int expansionDistance(int origin, int road) const {
        if (junctions[origin].owner != -1 || hasRoad(origin)) return roadLimit + 1;
        std::vector<int> distance(junctions.size(), 0);
        std::vector<int> frontier{origin};
        distance[origin] = 1;
        for (std::size_t i = 0; i < frontier.size(); ++i) {
            const int site = frontier[i];
            if (claimSiteOpen(site)) return distance[site];
            for (int e = 0; e < static_cast<int>(edges.size()); ++e) {
                const Edge& edge = edges[e];
                if (e == road || edge.owner != -1) continue;
                int next = -1;
                if (edge.a == site) next = edge.b;
                if (edge.b == site) next = edge.a;
                if (next == -1 || distance[next] != 0 || junctions[next].owner != -1 || hasRoad(next)) continue;
                distance[next] = distance[site] + 1;
                frontier.push_back(next);
            }
        }
        return roadLimit + 1;
    }

    double siteValue(int j) const {
        std::array<bool, 6> already{};
        std::array<bool, 6> added{};
        if (setup) {
            for (const Hex& hex : hexes) {
                for (const int corner : hex.corners)
                    if (junctions[corner].owner == current) already[hex.resource] = true;
            }
        }
        double value = 0;
        for (const Hex& hex : hexes) {
            if (std::find(hex.corners.begin(), hex.corners.end(), j) == hex.corners.end()) continue;
            value += (6 - std::abs(7 - hex.number)) * 0.22;
            if (!added[hex.resource] && !already[hex.resource]) value += 0.5;
            added[hex.resource] = true;
        }
        return value;
    }

}; }
