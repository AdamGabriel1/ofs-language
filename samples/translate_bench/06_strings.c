#include <string.h>

int tamanho(const char *s) {
    int n = 0;
    while (s[n] != '\0') {
        n++;
    }
    return n;
}

int main(void) {
    const char *msg = "ola";
    return tamanho(msg) + (int)strlen(msg);
}
