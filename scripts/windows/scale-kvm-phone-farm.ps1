# Scale Hyper-V VM kvm-phone-farm for stable multi-phone CVD.
# Host currently ~56 GiB / 12 logical CPUs — give the farm room to breathe.
$ErrorActionPreference = 'Stop'
$VmName = 'kvm-phone-farm'
$CpuCount = 8
# 16 GiB fits this host with other VMs running (~20 GiB free). Raise if the host has spare RAM.
$MemoryBytes = 16GB

$vm = Get-VM -Name $VmName
Write-Host "VM $VmName state=$($vm.State) cpus=$($vm.ProcessorCount) memGB=$([math]::Round($vm.MemoryStartup/1GB,1))"

if ($vm.State -ne 'Off') {
    Write-Host "Shutting down $VmName for resource change..."
    Stop-VM -Name $VmName -Force
    $deadline = (Get-Date).AddMinutes(5)
    do {
        Start-Sleep -Seconds 2
        $vm = Get-VM -Name $VmName
    } while ($vm.State -ne 'Off' -and (Get-Date) -lt $deadline)
    if ($vm.State -ne 'Off') {
        throw "VM did not power off in time (state=$($vm.State))"
    }
}

Set-VMProcessor -VMName $VmName -Count $CpuCount -ExposeVirtualizationExtensions $true
Set-VMMemory -VMName $VmName -DynamicMemoryEnabled $false -StartupBytes $MemoryBytes

$cpu = Get-VMProcessor -VMName $VmName
$mem = Get-VMMemory -VMName $VmName
if (-not $cpu.ExposeVirtualizationExtensions) {
    throw 'Nested virtualization (ExposeVirtualizationExtensions) is off'
}
if ($cpu.Count -ne $CpuCount) {
    throw "CPU count mismatch: $($cpu.Count)"
}
if ($mem.Startup -ne $MemoryBytes) {
    throw "Memory mismatch: $($mem.Startup)"
}

Start-VM -Name $VmName
Write-Host "Started $VmName with CPUs=$CpuCount MemoryGB=$([math]::Round($MemoryBytes/1GB,1)) nested=on"
Get-VM -Name $VmName | Select-Object Name, State, ProcessorCount, @{N='MemGB';E={[math]::Round($_.MemoryStartup/1GB,1)}} | Format-List
