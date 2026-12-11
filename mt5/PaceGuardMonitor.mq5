#property strict
#property version   "1.0"
#property description "Read-only Deriv MT5 demo activity feed for PaceGuard"

input string InpBridgeUrl = "http://127.0.0.1:4017";
input string InpBridgeToken = "PASTE_TOKEN_FROM_BRIDGE_CONSOLE";
input int InpSendEverySeconds = 2;
input int InpRequestTimeoutMs = 1200;

struct DealUpdate
  {
   ulong ticket;
   ulong position_id;
   long time;
   long entry;
   string side;
   string symbol;
   double volume;
   double price;
   double profit;
   double commission;
   double swap;
   double fee;
  };

DealUpdate pending[];

string JsonEscape(string value)
  {
   StringReplace(value, "\\", "\\\\");
   StringReplace(value, "\"", "\\\"");
   StringReplace(value, "\r", " ");
   StringReplace(value, "\n", " ");
   return value;
  }

int OnInit()
  {
   if(AccountInfoInteger(ACCOUNT_TRADE_MODE) != ACCOUNT_TRADE_MODE_DEMO)
     {
      Print("PaceGuard Monitor only runs on a demo account. No data was sent.");
      return INIT_FAILED;
     }
   if(InpBridgeToken == "" || InpBridgeToken == "PASTE_TOKEN_FROM_BRIDGE_CONSOLE")
     {
      Print("Set InpBridgeToken to the token printed by npm run mt5:bridge.");
      return INIT_PARAMETERS_INCORRECT;
     }
   EventSetTimer(MathMax(1, InpSendEverySeconds));
   Print("PaceGuard Monitor connected in read-only mode. It will not place or modify trades.");
   return INIT_SUCCEEDED;
  }

void OnDeinit(const int reason)
  {
   EventKillTimer();
   Comment("");
  }

void OnTradeTransaction(const MqlTradeTransaction &trans,
                        const MqlTradeRequest &request,
                        const MqlTradeResult &result)
  {
   if(trans.type != TRADE_TRANSACTION_DEAL_ADD || trans.deal == 0)
      return;
   if(!HistoryDealSelect(trans.deal))
      return;

   long deal_type = HistoryDealGetInteger(trans.deal, DEAL_TYPE);
   if(deal_type != DEAL_TYPE_BUY && deal_type != DEAL_TYPE_SELL)
      return;

   int n = ArraySize(pending);
   ArrayResize(pending, n + 1);
   pending[n].ticket = trans.deal;
   pending[n].position_id = (ulong)HistoryDealGetInteger(trans.deal, DEAL_POSITION_ID);
   pending[n].time = (long)HistoryDealGetInteger(trans.deal, DEAL_TIME);
   pending[n].entry = HistoryDealGetInteger(trans.deal, DEAL_ENTRY);
   pending[n].side = deal_type == DEAL_TYPE_BUY ? "buy" : "sell";
   pending[n].symbol = HistoryDealGetString(trans.deal, DEAL_SYMBOL);
   pending[n].volume = HistoryDealGetDouble(trans.deal, DEAL_VOLUME);
   pending[n].price = HistoryDealGetDouble(trans.deal, DEAL_PRICE);
   pending[n].profit = HistoryDealGetDouble(trans.deal, DEAL_PROFIT);
   pending[n].commission = HistoryDealGetDouble(trans.deal, DEAL_COMMISSION);
   pending[n].swap = HistoryDealGetDouble(trans.deal, DEAL_SWAP);
   pending[n].fee = HistoryDealGetDouble(trans.deal, DEAL_FEE);
  }

void OnTimer()
  {
   if(AccountInfoInteger(ACCOUNT_TRADE_MODE) != ACCOUNT_TRADE_MODE_DEMO)
      return;

   string deals = "[";
   for(int i = 0; i < ArraySize(pending); i++)
     {
      if(i > 0) deals += ",";
      deals += StringFormat(
         "{\"ticket\":\"%I64u\",\"position_id\":\"%I64u\",\"time\":%I64d,\"entry\":%I64d,\"side\":\"%s\",\"symbol\":\"%s\",\"volume\":%.8f,\"price\":%.10f,\"profit\":%.8f,\"commission\":%.8f,\"swap\":%.8f,\"fee\":%.8f}",
         pending[i].ticket, pending[i].position_id, pending[i].time, pending[i].entry,
         pending[i].side, JsonEscape(pending[i].symbol), pending[i].volume, pending[i].price,
         pending[i].profit, pending[i].commission, pending[i].swap, pending[i].fee);
     }
   deals += "]";

   string positions = "[";
   int count = 0;
   for(int p = 0; p < PositionsTotal(); p++)
     {
      ulong ticket = PositionGetTicket(p);
      if(ticket == 0) continue;
      if(count > 0) positions += ",";
      long type = PositionGetInteger(POSITION_TYPE);
      positions += StringFormat(
         "{\"symbol\":\"%s\",\"side\":\"%s\",\"volume\":%.8f,\"profit\":%.8f,\"position_id\":\"%I64d\",\"time\":%I64d,\"open_price\":%.10f}",
         JsonEscape(PositionGetString(POSITION_SYMBOL)), type == POSITION_TYPE_SELL ? "sell" : "buy",
         PositionGetDouble(POSITION_VOLUME), PositionGetDouble(POSITION_PROFIT),
         PositionGetInteger(POSITION_IDENTIFIER), PositionGetInteger(POSITION_TIME),
         PositionGetDouble(POSITION_PRICE_OPEN));
      count++;
     }
   positions += "]";

   string body = StringFormat(
      "{\"account_id\":\"%I64d\",\"currency\":\"%s\",\"server\":\"%s\",\"is_demo\":true,\"balance\":%.8f,\"equity\":%.8f,\"open_positions\":%s,\"deals\":%s}",
      AccountInfoInteger(ACCOUNT_LOGIN),
      JsonEscape(AccountInfoString(ACCOUNT_CURRENCY)),
      JsonEscape(AccountInfoString(ACCOUNT_SERVER)),
      AccountInfoDouble(ACCOUNT_BALANCE), AccountInfoDouble(ACCOUNT_EQUITY), positions, deals);

   char data[];
   int length = StringToCharArray(body, data, 0, WHOLE_ARRAY, CP_UTF8);
   if(length > 0) ArrayResize(data, length - 1);
   char response[];
   string response_headers;
   string headers = "Content-Type: application/json\r\nAuthorization: Bearer " + InpBridgeToken + "\r\n";
   int status = WebRequest("POST", InpBridgeUrl + "/snapshot", headers,
                           InpRequestTimeoutMs, data, response, response_headers);
   if(status >= 200 && status < 300)
     {
      ArrayResize(pending, 0);
      Comment(StringFormat("PaceGuard connected · %d open position(s) · read-only", PositionsTotal()));
     }
   else if(status == -1)
     {
      Print("PaceGuard bridge request failed. Allow http://127.0.0.1:4017 in MT5 WebRequest settings. Error ", GetLastError());
     }
   else
      Print("PaceGuard bridge returned HTTP ", status, ". Check the bridge token and demo account.");
  }
