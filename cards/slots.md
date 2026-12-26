# Patch desk · slot arithmetic

Ask for LanternSlots to check an endpoint. Count starts from one in
each universe. The inclusive last slot equals start plus width minus
one. An end at 512 fits. An end at 513 spills. Adjacent footprints are
fine. Shared addresses are disallowed in this show, even for identical
units. The same address in two different universes is independent.

DATA {"kind":"slots","first":1,"last":512,"sharing":false}
