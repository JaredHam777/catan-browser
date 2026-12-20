struct History {
  signed char row[64][32];
  int cursor;
};
D int rel(Game& g, int j, int a) { return j < 0 ? 4 : (j + g.n - a) % g.n; }
D void logEvent(History& h, Game& g, Action z, int a, int before[4][5],
                int mode, int pre, int awards) {
  int k = z.kind, x = z.x;
  signed char* last = h.row[(h.cursor + 63) % 64];
  if (k == End) {
    last[6] |= 1;
    return;
  }
  bool merge = (last[6] & 8) && h.cursor;
  if (h.cursor && !(last[6] & 1) && last[1] == a &&
      ((k == Buy && last[0] == Buy + 1) ||
       (k == Bank && last[0] == Bank + 1 && last[3] == x)))
    merge = true;
  signed char* e = merge ? last : h.row[h.cursor++ % 64];
  if (!merge) {
    for (int i = 0; i < 32; i++) e[i] = 0;
    e[0] = k + 1;
    e[1] = a;
    e[2] = e[3] = e[4] = -1;
    e[6] = pre ? 2 : 0;
  }
  e[6] &= ~8;
  if (k == Claim || k == City || k == Move) e[3] = x;
  if (k == Road) {
    if (e[3] < 0)
      e[3] = x;
    else
      e[4] = x;
  }
  if (k == Buy || k == Bank) {
    e[5]++;
    if (k == Bank) e[3] = x;
  }
  if (k == Play) e[5] = x;
  if (k == Roll) e[5] = g.roll;
  if (k == Pick && mode < 0) e[4] = x;
  if (k == Steal || k == Deal) e[2] = x;
  if (k == Accept || k == Pass || k == Counter) e[2] = g.c;
  if (k == Ask || k == Accept || k == Pass || k == Counter || k == Deal)
    for (int r = 0; r < 5; r++)
      e[27 + r] = k == Deal      ? g.offers[x][r]
                  : k == Counter ? z.terms[r]
                                 : g.ask[r];
  if (k == Claim && g.anchor >= 0) e[6] |= 4;
  if (g.anchor >= 0 || g.free || g.choose || g.theft || (k == Play && g.pawn) ||
      (k == Discard && g.p[a].owed))
    e[6] |= 8;
  if (awards != g.longest * 8 + g.largest) e[6] |= 16;
  for (int j = 0; j < 4; j++)
    for (int r = 0; r < 5; r++)
      e[7 + 5 * j + r] += g.p[j].res[r] - before[j][r];
}
struct Obs {
  float tile[19][21], v[54][16], edge[72][5], pl[4][32], global[96];
  signed char hist[64][32], reject[4][16][5];
  int live[4], actor, current, n;
  Mask mask;
};
#ifndef __CUDACC__
#include "trades.cuh"
#endif
D int observe(const Board& b, Game& g, History& h, Obs& o, Trades* trades=nullptr) {
  o = Obs{};
  int a = g.actor();
  o.actor = a;
  o.current = rel(g, g.c, a);
  o.n = g.n;
  g.legal(b, o.mask);
  int blocked=trades?trades->filter(g,o.mask):0;
  for (int t = 0; t < 19; t++) {
    int d = g.number[t] - 7, w = g.number[t] ? 6 - (d < 0 ? -d : d) : 0;
    o.tile[t][g.terrain[t]] = 1;
    o.tile[t][6 + g.number[t]] = 1;
    o.tile[t][19] = w * .2f;
    o.tile[t][20] = g.robber == t;
    if (w)
      for (int v : b.tiles[t])
        if (g.owner[v] >= 0)
          o.pl[rel(g, g.owner[v], a)][5 + g.terrain[t]] +=
              w * g.level[v] / 36.f;
  }
  for (int v = 0; v < 54; v++) {
    float* f = o.v[v];
    f[rel(g, g.owner[v], a)] = 1;
    f[5 + g.level[v]] = 1;
    f[8 + b.port[v]] = 1;
    f[15] = v == g.anchor;
  }
  for (int i = 0; i < 72; i++) o.edge[i][rel(g, g.edge[i], a)] = 1;
  float* f = o.global;
  for (int j = 0; j < g.n; j++) {
    int s = rel(g, j, a);
    float* q = o.pl[s];
    Player& u = g.p[j];
    o.live[s] = 1;
    for (int r = 0; r < 5; r++) {
      q[r] = u.res[r];
      q[10 + r] = g.rate(b, j, r) * .25f;
      q[16] += u.dev[r] * .1f;
      if (g.poll) f[15 + 5 * s + r] = g.offers[j][r] / 5.f;
      for (int i = 0; i < 16 && i < g.count[j]; i++)
        o.reject[s][i][r] = g.reject[j][i][r];
    }
    q[15] = u.publicScore() * .1f;
    q[17] = u.army * .2f;
    q[18] = u.route / 15.f;
    q[19] = g.longest == j;
    q[20] = g.largest == j;
    q[21] = u.huts * .2f;
    q[22] = u.towers * .25f;
    q[23] = u.roads / 15.f;
    q[24] = u.total() / 20.f;
    q[25] = u.owed * .1f;
    q[26] = j == g.c;
    q[27] = j == a;
    q[28] = g.fatigue[j] * .1f;
    q[29] = g.count[j] * .1f;
    q[30] = g.poll && j != g.c &&
            ((j - g.c + g.n) % g.n <
             (g.reply < 0 ? g.n : (g.reply - g.c + g.n) % g.n));
    q[31] = 1;
  }
  for (int r = 0; r < 5; r++) {
    f[r] = g.supply[r] / 19.f;
    f[5 + r] = g.p[a].dev[r];
    f[10 + r] = g.p[a].fresh[r];
    if (g.poll || g.direct) f[35 + r] = g.ask[r];
  }
  f[40] = g.n * .25f;
  f[41] = g.turn * .005f;
  f[42] = g.left * .04f;
  f[43] = g.picks * .125f;
  f[44] = g.picks < 2 * g.n;
  f[45] = g.free;
  f[46] = g.choose;
  f[47] = g.played;
  f[48] = g.poll;
  f[49] = g.attempts;
  if (trades && trades->requests>g.attempts) f[49]=trades->requests;
  f[50 + g.roll] = 1;
  f[63] = g.direct;
  for (int i = 0; i < 18; i++) f[64 + i] = o.mask.kind[i];
  for (int i = 0; i < 64; i++) {
    signed char* e = h.row[(h.cursor + i) % 64];
    if (!e[0]) continue;
    for (int l = 0; l < 32; l++) o.hist[i][l] = e[l];
    o.hist[i][1] = rel(g, e[1], a);
    o.hist[i][2] = rel(g, e[2], a);
    for (int j = 0; j < g.n; j++)
      for (int r = 0; r < 5; r++)
        o.hist[i][7 + 5 * rel(g, j, a) + r] = e[7 + 5 * j + r];
  }
  // All player-facing targets are observer relative.
  int deal[4] = {}, steal[4] = {};
  for (int j = 0; j < g.n; j++) {
    deal[rel(g, j, a)] = o.mask.deal[j];
    steal[rel(g, j, a)] = o.mask.steal[j];
  }
  for (int i = 0; i < 4; i++) {
    o.mask.deal[i] = deal[i];
    o.mask.steal[i] = steal[i];
  }
  return blocked;
}
#ifdef __CUDACC__
extern "C" __global__ void run(Board* b, Game* games, History* histories,
                               Trades* memories, Obs* obs, Action* actions, int* stats, int N,
                               int init) {
  int i = blockIdx.x * blockDim.x + threadIdx.x;
  if (i >= N) return;
  Game& g = games[i];
  History& h = histories[i];
  int* s = stats + i * 12;
  for (int l = 0; l < 12; l++) s[l] = 0;
  Trades& mem=memories[i];
  if (init == -2) {
    // One-time upgrade of old checkpoints. Recover prior inventories from retained events.
    mem.clear();
    int stock[20]={};
    for(int j=0;j<g.n;j++)for(int r=0;r<5;r++)stock[5*j+r]=g.p[j].res[r];
    for(int k=1;k<=64&&k<=h.cursor;k++){
      signed char* e=h.row[(h.cursor+64-k)%64];
      int kind=e[0]-1;
      if((e[6]&1)||kind<Ask||kind>Cancel)break;
      if(kind==Ask)mem.requests++;
      if(kind==Deal){
        for(int r=0;r<20;r++)mem.prior[mem.length][r]=stock[r]-=e[7+r];
        mem.length++;
      }
    }
  } else if (init == -1) {
  } else if (init) {
    g.reset(*b, init + 2654435761u * i, 0, 0);
    h = History{};mem.clear();
  } else {
    Action z = actions[i];
    int a = g.actor(), mode = g.choose, pre = !g.roll,
        awards = g.longest * 8 + g.largest;
    if (z.kind == Deal || z.kind == Steal) z.x = (z.x + a) % g.n;
    bool changed = false;
    if (z.kind == Deal && z.x >= 0 && z.x < g.n)
      for (int r = 0; r < 5; r++) changed |= g.offers[z.x][r] != g.ask[r];
    if (z.kind == Counter || (z.kind == Ask && !g.askOK(z.terms)) ||
        (z.kind == Deal && (!g.poll || g.reply >= 0 || a != g.c ||
                            z.x < 0 || z.x >= g.n || changed || !g.termsOK(z.x, g.offers[z.x])))) {
      s[10] = 2;
      s[11] = observe(*b, g, h, obs[i], &mem);
      return;
    }
    int before[4][5];
    for (int j = 0; j < 4; j++)
      for (int r = 0; r < 5; r++) before[j][r] = g.p[j].res[r];
    mem.record(g,z.kind);
    g.step(*b, z);
    logEvent(h, g, z, a, before, mode, pre, awards);
    s[0] = g.winner + 1;
    s[1] = g.turn;
    s[2] = g.n;
    s[3] = g.steps;
    s[4] = g.attempts;
    for (int j = 0; j < 4; j++) s[5 + j] = g.p[j].publicScore();
    for (int r = 0; r < 5; r++) {
      int sum = g.supply[r];
      if (sum < 0) s[10] = 1;
      for (int j = 0; j < g.n; j++) {
        sum += g.p[j].res[r];
        if (g.p[j].res[r] < 0) s[10] = 1;
      }
      if (sum != 19) s[10] = 1;
    }
    // Watchdog truncations bootstrap separately. No negotiation quota.
    s[9] = g.winner < 0 && (g.steps > 512 || g.turn >= 1200);
    if (g.winner >= 0 || s[9]) {
      g.reset(*b, g.rng(2147483647) + 1, 0, 0);
      h = History{};mem.clear();
    }
  }
  s[11]=observe(*b,g,h,obs[i],&mem);
  int ok = 0;
  for (int v : obs[i].mask.kind) ok |= v;
  if (!ok) s[10] = 2;
}
// Fused absolute-seat GAE for the ordinary win critic and shaped critic.
// One lane per seat. Rollout boundaries use tail, never a fabricated terminal.
extern "C" __global__ void returns_kernel(Board*, float* value, float* tail,
    float* production, int* stats, float* advantages, float* returns,
    float* bonuses, int count, int horizon, int scaleMilli) {
  int lane = blockIdx.x * blockDim.x + threadIdx.x;
  if (lane >= count*4) return;
  int seat=lane%4;
  float winNext=tail[2*(lane-seat)+seat], shapeNext=tail[2*(lane-seat)+seat+4];
  float winAdv=0, shapeAdv=0;
  for(int t=horizon-1;t>=0;--t) {
    int i=t*count*4+lane;
    int col=2*(i-seat)+seat;
    int* row=stats+12*(i/4);
    bool terminal=row[0]!=0, cut=row[9]!=0;
    float reward=row[0]==seat+1?1.f:0.f;
    float delta=scaleMilli*.001f*((terminal?0.f:production[i+count*4])-production[i]);
    winAdv=cut?0.f:reward+(terminal?0.f:winNext+.97f*winAdv)-value[col];
    shapeAdv=cut?0.f:reward+delta+(terminal?0.f:shapeNext+.97f*shapeAdv)-value[col+4];
    winNext=value[col]; shapeNext=value[col+4];
    advantages[i]=shapeAdv;
    returns[col]=winNext+winAdv;
    returns[col+4]=shapeNext+shapeAdv;
    bonuses[i]=cut?0.f:delta;
  }
}
extern "C" __global__ void check(Board* b, int* cases, int* errors, int N) {
  int i = blockIdx.x * blockDim.x + threadIdx.x;
  if (i >= N) return;
  int* row = cases + i * (711 * 2 + 264 + 8);
  Game g = *(Game*)row;
  Mask mask;
  g.legal(*b, mask);
  for (int j = 0; j < 264; j++)
    if (((int*)&mask)[j] != row[719 + j]) errors[i] = j + 1;
  g.step(*b, *(Action*)(row + 711), row[718]);
  for (int j = 0; j < 711; j++)
    if (((int*)&g)[j] != row[983 + j]) errors[i] = 1000 + j;
}
static_assert(sizeof(Game) == 711 * 4 && sizeof(Mask) == 264 * 4 &&
                  sizeof(History) == 2052,
              "ABI");

#endif
