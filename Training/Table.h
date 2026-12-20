#pragma once
// Match.h adjudicates every move, including policy actions. The shadow Game
// exists solely to supply the same observer and event encoder as training.
#include "../Source/Tide/Match.h"
#include "rules.cuh"
#include "sim.cu"
using K = tide::Kind;
static_assert(sizeof(Obs) == 2710 * 4 && sizeof(Action) == 7 * 4);

struct Table {
  tide::Match m;
  Game g;
  History h{};
  Trades trades{};
  int seat;
  Table(Board& board, int n, int slot, unsigned seed)
      : m(n, seed), seat(slot % n) {
    g.reset(board, seed, n, 0);
    g.c = 0;
    m.setFirstSeat(0);
    m.robber = g.robber;
    for (int t = 0; t < 19; t++) {
      m.hexes[t].resource = g.terrain[t];
      m.hexes[t].number = g.number[t];
    }
  }
  bool advance(Action z, bool neural, const tide::Action* selected = nullptr) {
    int a = m.actor(), before[4][5], mode = g.choose, pre = !g.roll,
        awards = g.longest * 8 + g.largest;
    for (int j = 0; j < 4; j++)
      for (int r = 0; r < 5; r++) before[j][r] = g.p[j].res[r];
    tide::Action act;
    if (!neural) {
      act = selected ? *selected : m.bot();
      int kinds[] = {Claim,   Road,   City,    Bank, End,   Roll,
                     Buy,     Play,   Discard, Move, Steal, Pick,
                     Counter, Accept, Pass,    Deal, Cancel};
      z.kind = kinds[int(act.kind)];
      z.x = act.target;
      if (z.kind == Bank) z.x = 5 * z.x + act.other;

    } else {
      if (z.kind == Counter || z.kind < 0 || z.kind >= 18) return false;
      K kinds[] = {K::Roll,    K::End,   K::Claim, K::Road,   K::Upgrade,
                   K::Buy,     K::Play,  K::Trade, K::Offer,  K::Accept,
                   K::Decline, K::Offer, K::Deal,  K::Cancel, K::Discard,
                   K::Move,    K::Steal, K::Pick};
      if (z.kind == Deal || z.kind == Steal) z.x = (z.x + a) % g.n;
      act.kind = kinds[z.kind];
      if (z.kind == Bank) {
        act.target = z.x / 5;
        act.other = z.x % 5;
      } else if (z.kind == Claim || z.kind == Road || z.kind == City ||
                 z.kind == Play || z.kind == Deal || z.kind >= Discard)
        act.target = z.x;
    }
    int forced = z.kind == Buy && m.deck.size() ? m.deck.back() : -1;
    if (z.kind == Ask) {
      tide::Stock pay{}, get{};
      for (int r = 0; r < 5; r++)
        if (z.terms[r] < 0)
          pay[r] = -z.terms[r];
        else
          get[r] = z.terms[r];
      if (!m.ask(pay, get)) return false;
    } else if (!m.apply(act))
      return false;
    if (z.kind == Roll) forced = m.roll;
    if (z.kind == Steal)
      for (int r = 0; r < 5; r++)
        if (m.players[a].stock[r] > before[a][r]) forced = r;
    trades.record(g,z.kind);
    g.step(*boardPtr, z, forced);
    logEvent(h, g, z, a, before, mode, pre, awards);
    for (int j = 0; j < g.n; j++) {
      if (g.p[j].score != m.players[j].points) return false;
      for (int r = 0; r < 5; r++)
        if (g.p[j].res[r] != m.players[j].stock[r]) return false;
    }
    return m.actor() == g.actor() && m.winner == g.winner;
  }
  Board* boardPtr = nullptr;
};
