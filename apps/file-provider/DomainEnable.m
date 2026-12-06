#import <Foundation/Foundation.h>
#import <FileProvider/FileProvider.h>
#import <objc/message.h>

typedef void (^OinkDomainEnableCompletion)(NSError * _Nullable error);
typedef void (^OinkDomainListCompletion)(NSArray<NSFileProviderDomain *> * _Nullable domains, NSError * _Nullable error);

static bool oinkFail(NSError **error, NSString *description) {
    if (error) {
        *error = [NSError errorWithDomain:@"OinkFileProvider"
                                     code:2
                                 userInfo:@{NSLocalizedDescriptionKey: description}];
    }
    return false;
}

// macOS 14 creates hidden File Provider domains with userEnabled=NO and exposes
// no Finder "Enable" control for them. The public API has no setter, but the
// File Provider private class does. Keep the dependency in this one shim so it
// can be removed when a public path exists, and fail closed if its shape changes.
bool OinkFPEnableDomain(NSString *providerIdentifier, NSString *domainIdentifier, NSError **error) {
    if (!providerIdentifier || !domainIdentifier) {
        return oinkFail(error, @"File Provider enablement needs a provider and domain identifier");
    }
    dispatch_semaphore_t listed = dispatch_semaphore_create(0);
    __block NSArray<NSFileProviderDomain *> *domains = nil;
    __block NSError *listError = nil;
    OinkDomainListCompletion listCompletion = [^(NSArray<NSFileProviderDomain *> *found, NSError *failure) {
        domains = found;
        listError = failure;
        dispatch_semaphore_signal(listed);
    } copy];
    ((void (*)(id, SEL, OinkDomainListCompletion))objc_msgSend)(
        [NSFileProviderManager class], NSSelectorFromString(@"getDomainsWithCompletionHandler:"), listCompletion);
    if (dispatch_semaphore_wait(listed, dispatch_time(DISPATCH_TIME_NOW, 5 * NSEC_PER_SEC)) != 0) {
        return oinkFail(error, @"File Provider domain lookup timed out");
    }
    if (listError) {
        if (error) *error = listError;
        return false;
    }
    NSFileProviderDomain *domain = nil;
    for (NSFileProviderDomain *candidate in domains) {
        if ([candidate.identifier isEqualToString:domainIdentifier]) {
            domain = candidate;
            break;
        }
    }
    if (!domain) {
        return oinkFail(error, @"Oink file extension is not registered");
    }
    Class cls = NSClassFromString(@"FPProviderDomain");
    if (!cls) {
        return oinkFail(error, @"File Provider internal domain class is unavailable");
    }
    id internal = ((id (*)(id, SEL, NSString *, NSFileProviderDomain *))objc_msgSend)(
        [cls alloc], NSSelectorFromString(@"initWithProviderID:domain:"), providerIdentifier, domain);
    if (!internal) {
        return oinkFail(error, @"File Provider internal domain could not be created");
    }
    SEL setter = NSSelectorFromString(@"setEnabled:completionHandler:");
    if (![internal respondsToSelector:setter]) {
        return oinkFail(error, @"File Provider domain enablement is unavailable");
    }
    dispatch_semaphore_t done = dispatch_semaphore_create(0);
    __block NSError *enableError = nil;
    OinkDomainEnableCompletion completion = [^(NSError *failure) {
        enableError = failure;
        dispatch_semaphore_signal(done);
    } copy];
    ((void (*)(id, SEL, BOOL, OinkDomainEnableCompletion))objc_msgSend)(internal, setter, YES, completion);
    if (dispatch_semaphore_wait(done, dispatch_time(DISPATCH_TIME_NOW, 5 * NSEC_PER_SEC)) != 0) {
        return oinkFail(error, @"File Provider domain enablement timed out");
    }
    if (enableError) {
        if (error) *error = enableError;
        return false;
    }
    return true;
}
