-- The AI cost shown in Life OS used three times the real price. Puts past
-- entries right. Only touches ones worked out at the wrong price, so it's safe twice.
update public.ai_log set estimated_cost = round((input_tokens * 5 + output_tokens * 25) / 1000000.0, 6)
where input_tokens is not null and output_tokens is not null and input_tokens + output_tokens > 0
  and abs(estimated_cost - (input_tokens * 15 + output_tokens * 75) / 1000000.0) < 0.000001;
