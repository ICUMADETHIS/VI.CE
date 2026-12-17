// All callers use WaveSize(32). The low word contains every matching lane.
// The counters are additive only: no caller consumes the previous value.
// Two waves can therefore count a shared bin independently without a group rendezvous.
uint viceBinCount(uint binId)
{
    if (binId == 65535u) return 0u;
    uint peers = WaveMatch(binId).x;
    return WaveGetLaneIndex() == uint(firstbitlow(peers)) ? countbits(peers) : 0u;
}
