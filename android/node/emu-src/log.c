// The phone's log library, printing instead. Only for tests off the phone.
#include <stdio.h>
#include <stdarg.h>
#include <stdlib.h>
int __android_log_write(int p, const char* t, const char* s) { return fprintf(stderr, "%s: %s\n", t, s); }
int __android_log_vprint(int p, const char* t, const char* f, va_list a) { fprintf(stderr, "%s: ", t); int n = vfprintf(stderr, f, a); fputc('\n', stderr); return n; }
int __android_log_print(int p, const char* t, const char* f, ...) { va_list a; va_start(a, f); int n = __android_log_vprint(p, t, f, a); va_end(a); return n; }
void __android_log_assert(const char* c, const char* t, const char* f, ...) { va_list a; va_start(a, f); __android_log_vprint(7, t, f ? f : c, a); abort(); }
int __android_log_is_loggable(int p, const char* t, int d) { return 0; }
int __android_log_buf_write(int b, int p, const char* t, const char* s) { return __android_log_write(p, t, s); }
int __android_log_buf_print(int b, int p, const char* t, const char* f, ...) { return 0; }
void __android_log_set_abort_message(const char* s) {}
void __android_log_call_aborter(const char* s) { abort(); }
